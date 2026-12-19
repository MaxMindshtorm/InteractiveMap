package middleware

import (
	"errors"
	"net/http"
	"strings"

	"interactive-map/auth"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
)

func AdminAuthMiddleware(tokens auth.Service) gin.HandlerFunc {
	return func(c *gin.Context) {
		parts := strings.SplitN(c.GetHeader("Authorization"), " ", 2)
		if len(parts) != 2 || parts[0] != "Bearer" || parts[1] == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization required"})
			c.Abort()
			return
		}
		claims, err := tokens.Parse(parts[1])
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			c.Abort()
			return
		}
		var admin models.Admin
		if err := db.DB.First(&admin, "id = ?", claims.Subject).Error; err != nil {
			if !errors.Is(err, gorm.ErrRecordNotFound) {
				c.Set("auditReason", "database_failure")
				c.JSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
				c.Abort()
				return
			}
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			c.Abort()
			return
		}
		if claims.Role != "admin" || admin.Role != claims.Role || admin.CredentialVersion != claims.CredentialVersion {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			c.Abort()
			return
		}
		c.Set("adminID", claims.Subject)
		c.Set("credentialVersion", admin.CredentialVersion)
		c.Set("adminName", admin.Name)
		c.Set("role", admin.Role)
		c.Next()
	}
}
