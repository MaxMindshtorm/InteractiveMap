package middleware

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// LoginRateLimit permits five failed attempts per client IP in each fifteen-minute window.
// ClientIP trusts forwarded headers only for proxies configured on the Gin engine.
func LoginRateLimit() gin.HandlerFunc {
	type attempt struct {
		failures int
		inflight int
		expires  time.Time
	}
	var mu sync.Mutex
	entries := map[string]attempt{}
	return func(c *gin.Context) {
		mu.Lock()
		now := time.Now()
		for ip, entry := range entries {
			if now.After(entry.expires) {
				delete(entries, ip)
			}
		}
		ip := c.ClientIP()
		entry := entries[ip]
		if entry.expires.IsZero() || now.After(entry.expires) {
			entry = attempt{expires: now.Add(15 * time.Minute)}
		}
		blocked := entry.failures+entry.inflight >= 5
		if !blocked {
			entry.inflight++
			entries[ip] = entry
		}
		mu.Unlock()
		if blocked {
			c.Set("auditReason", "rate_limited")
			c.Header("Retry-After", "900")
			c.JSON(http.StatusTooManyRequests, gin.H{"error": "Too many login attempts"})
			c.Abort()
			return
		}
		c.Next()
		mu.Lock()
		entry = entries[ip]
		entry.inflight--
		if c.Writer.Status() == http.StatusUnauthorized {
			entry.failures++
		} else if c.Writer.Status() == http.StatusOK {
			entry.failures = 0
		}
		entries[ip] = entry
		mu.Unlock()
	}
}
