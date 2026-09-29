package db

import (
	"embed"
	"fmt"
	"sort"
	"strings"

	"gorm.io/gorm"
)

//go:embed migrations/*.sql
var migrations embed.FS

func migrate(database *gorm.DB) error {
	if err := database.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`).Error; err != nil {
		return err
	}
	files, err := migrations.ReadDir("migrations")
	if err != nil {
		return err
	}
	sort.Slice(files, func(i, j int) bool { return files[i].Name() < files[j].Name() })
	for _, file := range files {
		if strings.HasSuffix(file.Name(), ".down.sql") {
			continue
		}
		var count int64
		if err := database.Table("schema_migrations").Where("version = ?", file.Name()).Count(&count).Error; err != nil {
			return err
		}
		if count > 0 {
			continue
		}
		body, err := migrations.ReadFile("migrations/" + file.Name())
		if err != nil {
			return err
		}
		if err := database.Transaction(func(tx *gorm.DB) error {
			if err := tx.Exec(string(body)).Error; err != nil {
				return err
			}
			return tx.Exec("INSERT INTO schema_migrations(version) VALUES (?)", file.Name()).Error
		}); err != nil {
			return fmt.Errorf("migration %s failed: %w", file.Name(), err)
		}
	}
	return nil
}

// RollbackLast reverts one schema version. Take a database backup first: data
// changes made by a migration, such as reverse-edge deduplication, are not
// reconstructed by a schema rollback.
func RollbackLast(database *gorm.DB) error {
	var versions []string
	if err := database.Table("schema_migrations").Order("version DESC").Limit(1).Pluck("version", &versions).Error; err != nil {
		return err
	}
	if len(versions) == 0 {
		return fmt.Errorf("no migration to roll back")
	}
	name := strings.TrimSuffix(versions[0], ".sql") + ".down.sql"
	body, err := migrations.ReadFile("migrations/" + name)
	if err != nil {
		return err
	}
	return database.Transaction(func(tx *gorm.DB) error {
		if err := tx.Exec(string(body)).Error; err != nil {
			return fmt.Errorf("rollback %s failed: %w", versions[0], err)
		}
		return tx.Exec("DELETE FROM schema_migrations WHERE version = ?", versions[0]).Error
	})
}
