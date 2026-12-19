package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"interactive-map/auth"
	"interactive-map/config"
	"interactive-map/db"
	"interactive-map/handlers"
	"interactive-map/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func main() {
	slog.SetDefault(slog.New(slog.NewJSONHandler(os.Stdout, nil)))
	cfg, err := config.Load()
	if err != nil {
		slog.Error("Invalid configuration", "error", err)
		os.Exit(1)
	}
	if err := db.ValidateSourceFiles(cfg.AdminPasswordFile, cfg.FloorAssetsDir); err != nil {
		slog.Error("Invalid runtime data configuration", "error", err)
		os.Exit(1)
	}
	if err := db.InitDB(cfg); err != nil {
		slog.Error("Database initialization failed", "error", err)
		os.Exit(1)
	}
	r := gin.New()
	if err := r.SetTrustedProxies(cfg.TrustedProxies); err != nil {
		slog.Error("Invalid trusted proxies")
		os.Exit(1)
	}
	r.Use(gin.CustomRecovery(func(c *gin.Context, _ any) {
		c.AbortWithStatusJSON(http.StatusInternalServerError, gin.H{"error": "Internal server error"})
	}))
	r.Use(func(c *gin.Context) {
		id := uuid.NewString()
		c.Set("requestID", id)
		c.Header("X-Request-ID", id)
		c.Next()
	})
	if len(cfg.CORSOrigins) > 0 {
		corsCfg := cors.Config{AllowOrigins: cfg.CORSOrigins, AllowMethods: []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"}, AllowHeaders: []string{"Authorization", "Content-Type"}}
		r.Use(cors.New(corsCfg))
	}
	r.GET("/health/live", func(c *gin.Context) { c.Status(http.StatusOK) })
	r.GET("/health/ready", func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		sqlDB, err := db.DB.DB()
		if err == nil {
			err = sqlDB.PingContext(ctx)
		}
		if err != nil {
			c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Database unavailable"})
			return
		}
		c.Status(http.StatusOK)
	})
	tokens := auth.Service{Secret: []byte(cfg.JWTSecret), Issuer: cfg.JWTIssuer, Audience: cfg.JWTAudience}
	api := r.Group("/api")
	api.POST("/login", middleware.AuditLogMiddleware(), middleware.LoginRateLimit(), handlers.Login(tokens))
	api.GET("/map", handlers.GetMap)
	api.GET("/floors", handlers.GetFloors)
	api.GET("/nodes", handlers.GetNodes)
	api.GET("/nodes/:id/qr", handlers.GenerateQR(cfg.PublicBaseURL))
	api.GET("/edges", handlers.GetEdges)
	api.GET("/route", handlers.CalculateRoute)
	api.GET("/specialists", handlers.GetSpecialists)
	protected := r.Group("/api")
	protected.Use(middleware.AuditLogMiddleware(), middleware.AdminAuthMiddleware(tokens))
	protected.GET("/auth/session", func(c *gin.Context) { c.Status(http.StatusNoContent) })
	protected.POST("/auth/logout-all", handlers.LogoutAll)
	protected.POST("/nodes", handlers.CreateNode)
	protected.PUT("/nodes/:id", handlers.UpdateNode)
	protected.DELETE("/nodes/:id", handlers.DeleteNode)
	protected.POST("/edges", handlers.CreateEdge)
	protected.PUT("/edges/:id", handlers.UpdateEdge)
	protected.DELETE("/edges/:id", handlers.DeleteEdge)
	protected.POST("/specialists", handlers.CreateSpecialist)
	protected.PUT("/specialists/:id", handlers.UpdateSpecialist)
	protected.DELETE("/specialists/:id", handlers.DeleteSpecialist)
	server := &http.Server{Addr: ":8080", Handler: r, ReadHeaderTimeout: cfg.ReadHeaderTimeout, ReadTimeout: cfg.ReadTimeout, WriteTimeout: cfg.WriteTimeout, IdleTimeout: cfg.IdleTimeout}
	serverErr := make(chan error, 1)
	go func() {
		serverErr <- server.ListenAndServe()
	}()
	slog.Info("HTTP server started", "address", server.Addr)
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	select {
	case err := <-serverErr:
		if !errors.Is(err, http.ErrServerClosed) {
			slog.Error("HTTP server failed", "error", err)
		}
		return
	case <-ctx.Done():
	}
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		slog.Error("HTTP shutdown failed", "error", err)
	}
}
