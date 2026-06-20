package middleware

import (
	"fmt"
	"net/http"
	"strings"

	"interactive-map/logger"

	"github.com/gin-gonic/gin"
)

func AuditLogMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		// Proceed with the request
		c.Next()

		// Skip if the request was unauthorized or not successful
		// (optional: we can log unauthorized attempts too, but usually audit is for successful actions)
		if c.Writer.Status() == http.StatusUnauthorized {
			return
		}

		// We only want to log modifying actions (POST, PUT, DELETE)
		method := c.Request.Method
		if method == http.MethodGet || method == http.MethodOptions {
			return
		}

		roleVal, exists := c.Get("role")
		var role string
		if exists {
			role = fmt.Sprintf("%v", roleVal)
		} else {
			role = "UnknownAdmin"
		}

		path := c.Request.URL.Path
		action := determineAction(method, path)

		logger.LogAdminAction(role, action, path)
	}
}

func determineAction(method, path string) string {
	if strings.HasPrefix(path, "/api/nodes") {
		switch method {
		case http.MethodPost:
			return "Create Node"
		case http.MethodPut:
			return "Update Node"
		case http.MethodDelete:
			return "Delete Node"
		}
	} else if strings.HasPrefix(path, "/api/edges") {
		switch method {
		case http.MethodPost:
			return "Create Edge"
		case http.MethodDelete:
			return "Delete Edge"
		}
	} else if strings.HasPrefix(path, "/api/specialists") {
		switch method {
		case http.MethodPost:
			return "Create Specialist"
		case http.MethodPut:
			return "Update Specialist"
		case http.MethodDelete:
			return "Delete Specialist"
		}
	}
	
	return fmt.Sprintf("%s on %s", method, path)
}
