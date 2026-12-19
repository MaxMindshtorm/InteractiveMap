package handlers

import (
	"errors"
	"net/http"
	"strconv"
	"strings"

	"interactive-map/auth"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

type LoginRequest struct {
	Name     string `json:"name"`
	Password string `json:"password"`
}

func Login(tokens auth.Service) gin.HandlerFunc {
	dummyHash, err := bcrypt.GenerateFromPassword([]byte("unknown account"), bcrypt.DefaultCost)
	if err != nil {
		panic(err)
	}
	return func(c *gin.Context) {
		var req LoginRequest
		if err := decodeStrict(c, &req); err != nil || strings.TrimSpace(req.Name) == "" || len([]rune(strings.TrimSpace(req.Name))) > 100 || req.Password == "" {
			c.Set("auditReason", "invalid_request")
			c.JSON(http.StatusBadRequest, gin.H{"error": "Укажите имя и пароль."})
			return
		}
		var admin models.Admin
		err := db.DB.WithContext(c.Request.Context()).Where("name = ?", strings.TrimSpace(req.Name)).Take(&admin).Error
		if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
			c.Set("auditReason", "database_failure")
			writeDBError(c, err)
			return
		}
		hash := []byte(admin.PasswordHash)
		if err != nil {
			hash = dummyHash
		}
		if bcrypt.CompareHashAndPassword(hash, []byte(req.Password)) != nil || err != nil {
			c.Set("auditReason", "invalid_credentials")
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Неверное имя или пароль."})
			return
		}
		token, err := tokens.Issue(admin.ID, admin.Role, admin.CredentialVersion)
		if err != nil {
			c.Set("auditReason", "token_issue_failed")
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
			return
		}
		c.Set("adminID", strconv.FormatUint(uint64(admin.ID), 10))
		c.Set("adminName", admin.Name)
		c.Set("role", admin.Role)
		c.Set("auditReason", "authenticated")
		c.JSON(http.StatusOK, gin.H{"token": token, "role": admin.Role})
	}
}

func LogoutAll(c *gin.Context) {
	result := db.DB.WithContext(c.Request.Context()).Model(&models.Admin{}).
		Where("id = ? AND credential_version = ?", c.GetString("adminID"), c.MustGet("credentialVersion")).
		UpdateColumn("credential_version", gorm.Expr("credential_version + 1"))
	if result.Error != nil {
		writeDBError(c, result.Error)
		return
	}
	if result.RowsAffected == 0 {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Сессия уже завершена."})
		return
	}
	c.Status(http.StatusNoContent)
}
