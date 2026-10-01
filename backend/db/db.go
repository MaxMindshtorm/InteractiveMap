package db

import (
	"bufio"
	"fmt"
	"log/slog"
	"os"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"

	"interactive-map/config"
	"interactive-map/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
	"gorm.io/gorm/logger"
)

var DB *gorm.DB

func ValidateSourceFiles(adminPasswordFile, floorAssetsDir string) error {
	if _, err := readAdminCredentials(adminPasswordFile); err != nil {
		return fmt.Errorf("admin password file: %w", err)
	}
	if _, err := discoverFloors(floorAssetsDir); err != nil {
		return fmt.Errorf("floor assets: %w", err)
	}
	return nil
}

func InitDB(cfg config.Config) error {
	var err error
	DB, err = Open(cfg)
	if err != nil {
		return err
	}
	slog.Info("Database connection established")
	if err := migrate(DB); err != nil {
		return fmt.Errorf("database migration failed: %w", err)
	}
	if err := syncFloors(DB, cfg.FloorAssetsDir); err != nil {
		return fmt.Errorf("floor synchronization failed: %w", err)
	}
	if err := syncAdmins(DB, cfg.AdminPasswordFile); err != nil {
		return fmt.Errorf("admin synchronization failed: %w", err)
	}
	return nil
}

func Open(cfg config.Config) (*gorm.DB, error) {
	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%d sslmode=disable TimeZone=UTC",
		cfg.DBHost, cfg.DBUser, cfg.DBPassword, cfg.DBName, cfg.DBPort)

	var database *gorm.DB
	var err error
	// Add retry logic for docker-compose startup where DB might not be ready instantly
	for i := 0; i < 5; i++ {
		database, err = gorm.Open(postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true}), &gorm.Config{Logger: logger.Discard})
		if err == nil {
			break
		}
		slog.Warn("Database unavailable; retrying", "attempt", i+1)
		time.Sleep(5 * time.Second)
	}
	if err != nil {
		return nil, fmt.Errorf("database connection failed after retries")
	}
	return database, nil
}

var floorFilePattern = regexp.MustCompile(`^stage([1-9][0-9]*)\.svg$`)

func discoverFloors(directory string) ([]models.Floor, error) {
	entries, err := os.ReadDir(directory)
	if err != nil {
		return nil, fmt.Errorf("cannot read floor asset directory")
	}
	floors := make([]models.Floor, 0)
	for _, entry := range entries {
		match := floorFilePattern.FindStringSubmatch(entry.Name())
		if match == nil {
			continue
		}
		info, err := entry.Info()
		if err != nil || !info.Mode().IsRegular() {
			return nil, fmt.Errorf("floor asset %s must be a regular file", entry.Name())
		}
		number, err := strconv.Atoi(match[1])
		if err != nil {
			return nil, fmt.Errorf("invalid floor asset name %s", entry.Name())
		}
		floors = append(floors, models.Floor{Number: number, Name: fmt.Sprintf("%d Этаж", number), ImagePath: fmt.Sprintf("/assets/stages/stage%d.svg", number)})
	}
	sort.Slice(floors, func(i, j int) bool { return floors[i].Number < floors[j].Number })
	if len(floors) == 0 {
		return nil, fmt.Errorf("no stageN.svg floor assets found")
	}
	for index, floor := range floors {
		if floor.Number != index+1 {
			return nil, fmt.Errorf("floor assets must be numbered continuously from stage1.svg")
		}
	}
	return floors, nil
}

func syncFloors(database *gorm.DB, directory string) error {
	floors, err := discoverFloors(directory)
	if err != nil {
		return err
	}
	desired := make(map[int]bool, len(floors))
	for _, floor := range floors {
		desired[floor.Number] = true
	}
	if err := database.Transaction(func(tx *gorm.DB) error {
		var existing []models.Floor
		if err := tx.Find(&existing).Error; err != nil {
			return err
		}
		for _, floor := range existing {
			if desired[floor.Number] {
				continue
			}
			var nodes int64
			if err := tx.Model(&models.Node{}).Where("floor_id = ?", floor.Number).Count(&nodes).Error; err != nil {
				return err
			}
			if nodes > 0 {
				return fmt.Errorf("stage%d.svg is missing while floor %d still has nodes", floor.Number, floor.Number)
			}
			if err := tx.Delete(&models.Floor{}, "number = ?", floor.Number).Error; err != nil {
				return err
			}
		}
		return tx.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "number"}},
			DoUpdates: clause.AssignmentColumns([]string{"name", "image_path"}),
		}).Create(&floors).Error
	}); err != nil {
		return fmt.Errorf("database write failed: %w", err)
	}
	slog.Info("Floors synchronized", "count", len(floors))
	return nil
}

type adminCredential struct {
	name, password string
}

func readAdminCredentials(path string) ([]adminCredential, error) {
	file, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("cannot open admin password file")
	}
	defer file.Close()
	credentials := make([]adminCredential, 0)
	names := map[string]bool{}
	passwords := map[string]bool{}
	scanner := bufio.NewScanner(file)
	for lineNumber := 1; scanner.Scan(); lineNumber++ {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		parts := strings.SplitN(line, ":", 2)
		if len(parts) != 2 {
			return nil, fmt.Errorf("line %d must use name: password format", lineNumber)
		}
		name, password := strings.TrimSpace(parts[0]), strings.TrimSpace(parts[1])
		if name == "" || len([]rune(name)) > 100 {
			return nil, fmt.Errorf("line %d has an invalid admin name", lineNumber)
		}
		if names[name] {
			return nil, fmt.Errorf("line %d repeats an admin name", lineNumber)
		}
		if err := validateAdminPassword(password); err != nil {
			return nil, fmt.Errorf("line %d: %w", lineNumber, err)
		}
		if passwords[password] {
			return nil, fmt.Errorf("line %d repeats an admin password", lineNumber)
		}
		names[name] = true
		passwords[password] = true
		credentials = append(credentials, adminCredential{name: name, password: password})
	}
	if err := scanner.Err(); err != nil {
		return nil, fmt.Errorf("cannot read admin password file")
	}
	if len(credentials) == 0 {
		return nil, fmt.Errorf("admin password file contains no accounts")
	}
	return credentials, nil
}

func validateAdminPassword(password string) error {
	if len([]rune(password)) < 12 {
		return fmt.Errorf("admin password must contain at least 12 characters")
	}
	characters := map[rune]bool{}
	for _, character := range password {
		characters[character] = true
	}
	lower := strings.ToLower(password)
	if len(characters) < 8 || strings.Contains(lower, "change-me") || strings.Contains(lower, "generate_before_run") {
		return fmt.Errorf("admin password is too predictable")
	}
	return nil
}

func syncAdmins(database *gorm.DB, path string) error {
	credentials, err := readAdminCredentials(path)
	if err != nil {
		return err
	}
	names := make([]string, 0, len(credentials))
	if err := database.Transaction(func(tx *gorm.DB) error {
		for _, credential := range credentials {
			names = append(names, credential.name)
			var admin models.Admin
			err := tx.Where("name = ?", credential.name).First(&admin).Error
			if err != nil && err != gorm.ErrRecordNotFound {
				return err
			}
			if err == gorm.ErrRecordNotFound {
				hash, err := bcrypt.GenerateFromPassword([]byte(credential.password), bcrypt.DefaultCost)
				if err != nil {
					return fmt.Errorf("password hashing failed")
				}
				admin = models.Admin{Name: credential.name, Role: "admin", PasswordHash: string(hash), CredentialVersion: 1}
				if err := tx.Create(&admin).Error; err != nil {
					return err
				}
				continue
			}
			updates := map[string]any{"role": "admin"}
			if bcrypt.CompareHashAndPassword([]byte(admin.PasswordHash), []byte(credential.password)) != nil {
				hash, err := bcrypt.GenerateFromPassword([]byte(credential.password), bcrypt.DefaultCost)
				if err != nil {
					return fmt.Errorf("password hashing failed")
				}
				updates["password_hash"] = string(hash)
				updates["credential_version"] = gorm.Expr("credential_version + 1")
			}
			if err := tx.Model(&admin).Updates(updates).Error; err != nil {
				return err
			}
		}
		return tx.Where("name NOT IN ?", names).Delete(&models.Admin{}).Error
	}); err != nil {
		return fmt.Errorf("database write failed: %w", err)
	}
	slog.Info("Administrators synchronized", "count", len(credentials))
	return nil
}
