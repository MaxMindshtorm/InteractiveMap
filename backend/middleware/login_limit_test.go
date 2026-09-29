package middleware

import (
	"bytes"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestLoginRateLimitCountsFailuresAndClearsAfterSuccess(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	router.POST("/login", LoginRateLimit(), func(c *gin.Context) {
		if c.Query("good") == "true" {
			c.Status(http.StatusOK)
		} else {
			c.Status(http.StatusUnauthorized)
		}
	})
	request := func(path string) int {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, path, nil))
		return recorder.Code
	}
	if got := request("/login"); got != http.StatusUnauthorized {
		t.Fatalf("first failure: %d", got)
	}
	if got := request("/login?good=true"); got != http.StatusOK {
		t.Fatalf("success: %d", got)
	}
	for i := 0; i < 5; i++ {
		if got := request("/login"); got != http.StatusUnauthorized {
			t.Fatalf("failure %d: %d", i, got)
		}
	}
	if got := request("/login?good=true"); got != http.StatusTooManyRequests {
		t.Fatalf("blocked: %d", got)
	}
}

func TestAuditIncludesRateLimitedLoginFields(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var output bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewJSONHandler(&output, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	router := gin.New()
	router.POST("/api/login", func(c *gin.Context) { c.Set("requestID", "request-test") }, AuditLogMiddleware(), LoginRateLimit(), func(c *gin.Context) {
		c.Set("auditReason", "invalid_credentials")
		c.Status(http.StatusUnauthorized)
	})
	for i := 0; i < 6; i++ {
		recorder := httptest.NewRecorder()
		router.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/api/login", nil))
	}
	lines := bytes.Split(bytes.TrimSpace(output.Bytes()), []byte("\n"))
	var event map[string]any
	if err := json.Unmarshal(lines[len(lines)-1], &event); err != nil {
		t.Fatal(err)
	}
	for key, want := range map[string]any{
		"actor_id": "anonymous", "actor_name": "anonymous", "role": "anonymous", "request_id": "request-test",
		"method": http.MethodPost, "resource_type": "login", "status": float64(http.StatusTooManyRequests),
		"success": false, "reason": "rate_limited",
	} {
		if got := event[key]; got != want {
			t.Errorf("%s = %#v, want %#v", key, got, want)
		}
	}
	if timestamp, ok := event["timestamp"].(string); !ok || timestamp == "" {
		t.Errorf("timestamp = %#v", event["timestamp"])
	}
}
