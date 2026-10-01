package handlers

import (
	"net/http"
	"strconv"

	"interactive-map/auth"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"golang.org/x/crypto/bcrypt"
)

type LoginRequest struct {
	Password string `json:"password"`
}

func Login(tokens auth.Service) gin.HandlerFunc {
	return func(c *gin.Context) {
		var req LoginRequest
		if err := decodeStrict(c, &req); err != nil || req.Password == "" {
			c.Set("auditReason", "invalid_request")
			c.JSON(http.StatusBadRequest, gin.H{"error": "Password is required"})
			return
		}
		var admins []models.Admin
		if err := db.DB.Find(&admins).Error; err != nil {
			c.Set("auditReason", "database_failure")
			writeDBError(c, err)
			return
		}
		for _, admin := range admins {
			if bcrypt.CompareHashAndPassword([]byte(admin.PasswordHash), []byte(req.Password)) != nil {
				continue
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
			return
		}
		c.Set("auditReason", "invalid_credentials")
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid password"})
	}
}
