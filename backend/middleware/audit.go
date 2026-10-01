package middleware

import (
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
)

func AuditLogMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Next()
		if c.Request.Method == http.MethodGet || c.Request.Method == http.MethodOptions {
			return
		}
		parts := strings.Split(strings.Trim(c.FullPath(), "/"), "/")
		resource := "unknown"
		if len(parts) > 1 {
			resource = parts[1]
		}
		actor := any("anonymous")
		if value, ok := c.Get("adminID"); ok {
			actor = value
		}
		role := any("anonymous")
		if value, ok := c.Get("role"); ok {
			role = value
		}
		actorName := any("anonymous")
		if value, ok := c.Get("adminName"); ok {
			actorName = value
		}
		requestID, _ := c.Get("requestID")
		resourceID, _ := c.Get("resourceID")
		if resourceID == nil {
			resourceID = c.Param("id")
		}
		status := c.Writer.Status()
		reason := "ok"
		if status >= 400 {
			reason = "request_rejected"
		}
		if value, ok := c.Get("auditReason"); ok {
			if value, ok := value.(string); ok {
				reason = value
			}
		}
		slog.Info("audit", "timestamp", time.Now().UTC().Format(time.RFC3339Nano),
			"actor_id", actor, "actor_name", actorName, "role", role, "request_id", requestID, "client_ip", c.ClientIP(),
			"method", c.Request.Method, "resource_type", resource, "resource_id", resourceID,
			"status", status, "success", status < 400, "reason", reason)
	}
}
