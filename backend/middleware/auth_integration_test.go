package middleware

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"interactive-map/auth"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

func TestCredentialVersionRevokesIssuedToken(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN not set")
	}
	root, err := gorm.Open(postgres.New(postgres.Config{DSN: dsn, PreferSimpleProtocol: true}), &gorm.Config{Logger: logger.Discard})
	if err != nil {
		t.Fatal(err)
	}
	schema := "test_auth_" + strings.ReplaceAll(uuid.NewString(), "-", "")
	if err := root.Exec("CREATE SCHEMA " + schema).Error; err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		if err := root.Exec("DROP SCHEMA " + schema + " CASCADE").Error; err != nil {
			t.Error(err)
		}
	})
	database, err := gorm.Open(postgres.New(postgres.Config{DSN: dsn + " search_path=" + schema, PreferSimpleProtocol: true}), &gorm.Config{Logger: logger.Discard})
	if err != nil {
		t.Fatal(err)
	}
	if err := database.AutoMigrate(&models.Admin{}); err != nil {
		t.Fatal(err)
	}
	admin := models.Admin{Name: "test-admin", Role: "admin", PasswordHash: "test", CredentialVersion: 1}
	if err := database.Create(&admin).Error; err != nil {
		t.Fatal(err)
	}
	previous := db.DB
	db.DB = database
	t.Cleanup(func() { db.DB = previous })

	tokens := auth.Service{Secret: []byte("0123456789abcdef0123456789abcdef"), Issuer: "map", Audience: "admin"}
	token, err := tokens.Issue(admin.ID, admin.Role, admin.CredentialVersion)
	if err != nil {
		t.Fatal(err)
	}
	gin.SetMode(gin.TestMode)
	router := gin.New()
	auditReason := ""
	router.Use(func(c *gin.Context) {
		c.Next()
		if value, ok := c.Get("auditReason"); ok {
			auditReason, _ = value.(string)
		}
	})
	router.GET("/session", AdminAuthMiddleware(tokens), func(c *gin.Context) { c.Status(http.StatusNoContent) })
	request := func() int {
		recorder := httptest.NewRecorder()
		req := httptest.NewRequest(http.MethodGet, "/session", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		router.ServeHTTP(recorder, req)
		return recorder.Code
	}
	if got := request(); got != http.StatusNoContent {
		t.Fatalf("valid session status = %d", got)
	}
	if err := database.Model(&admin).Update("credential_version", 2).Error; err != nil {
		t.Fatal(err)
	}
	if got := request(); got != http.StatusUnauthorized {
		t.Fatalf("revoked session status = %d", got)
	}
	if err := database.Migrator().DropTable(&models.Admin{}); err != nil {
		t.Fatal(err)
	}
	if got := request(); got != http.StatusInternalServerError {
		t.Fatalf("database failure status = %d", got)
	}
	if auditReason != "database_failure" {
		t.Fatalf("database failure audit reason = %q", auditReason)
	}
}
