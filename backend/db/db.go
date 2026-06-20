package db

import (
	"bufio"
	"fmt"
	"log"
	"os"
	"strings"
	"time"

	"interactive-map/models"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var DB *gorm.DB

func InitDB() {
	host := os.Getenv("DB_HOST")
	user := os.Getenv("DB_USER")
	password := os.Getenv("DB_PASSWORD")
	dbname := os.Getenv("DB_NAME")
	port := os.Getenv("DB_PORT")

	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=disable TimeZone=UTC",
		host, user, password, dbname, port)

	var err error
	// Add retry logic for docker-compose startup where DB might not be ready instantly
	for i := 0; i < 5; i++ {
		DB, err = gorm.Open(postgres.Open(dsn), &gorm.Config{})
		if err == nil {
			break
		}
		log.Printf("Failed to connect to database. Retrying in 5 seconds... (%v)", err)
		time.Sleep(5 * time.Second)
	}
	if err != nil {
		log.Fatalf("Failed to connect to database after retries: %v", err)
	}

	log.Println("Database connection established")

	// Migrate the schema
	err = DB.AutoMigrate(&models.Floor{}, &models.Node{}, &models.Edge{}, &models.Specialist{}, &models.Admin{})
	if err != nil {
		log.Fatalf("Failed to auto-migrate database: %v", err)
	}

	seedFloors()
	syncAdmins()
}

func seedFloors() {
	var count int64
	DB.Model(&models.Floor{}).Count(&count)
	if count == 0 {
		floors := []models.Floor{
			{Number: 1, Name: "1 Этаж", ImagePath: "/assets/stages/stage1.svg"},
			{Number: 2, Name: "2 Этаж", ImagePath: "/assets/stages/stage2.svg"},
			{Number: 3, Name: "3 Этаж", ImagePath: "/assets/stages/stage3.svg"},
		}
		DB.Create(&floors)
		log.Println("Seeded initial floors")
	}
}

func syncAdmins() {
	file, err := os.Open("../admin_passwords.txt")
	if err != nil {
		log.Printf("Warning: admin_passwords.txt not found or cannot be opened. Skipping admin sync. (%v)", err)
		return
	}
	defer file.Close()

	scanner := bufio.NewScanner(file)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}

		parts := strings.SplitN(line, ":", 2)
		if len(parts) != 2 {
			log.Printf("Warning: Invalid line format in admin_passwords.txt: %s", line)
			continue
		}

		role := strings.TrimSpace(parts[0])
		password := strings.TrimSpace(parts[1])

		hashedPassword, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
		if err != nil {
			log.Printf("Error hashing password for role %s: %v", role, err)
			continue
		}

		admin := models.Admin{Role: role}
		// Upsert logic: update password if role exists, otherwise create
		err = DB.Where(models.Admin{Role: role}).Assign(models.Admin{PasswordHash: string(hashedPassword)}).FirstOrCreate(&admin).Error
		if err != nil {
			log.Printf("Error saving admin %s: %v", role, err)
		}
	}

	if err := scanner.Err(); err != nil {
		log.Printf("Error reading admin_passwords.txt: %v", err)
	} else {
		log.Println("Admin passwords synchronized from admin_passwords.txt")
	}
}
