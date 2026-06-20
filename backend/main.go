package main

import (
	"log"

	"interactive-map/db"
	"interactive-map/handlers"
	"interactive-map/logger"
	"interactive-map/middleware"

	"github.com/gin-contrib/cors"
	"github.com/gin-gonic/gin"
)
func main() {
	// Initialize database
	db.InitDB()

	// Initialize audit logger
	logger.InitAuditLogger()

	// Setup Gin router
	r := gin.Default()

	// Setup CORS
	config := cors.DefaultConfig()
	config.AllowAllOrigins = true
	r.Use(cors.New(config))

	// Public API Routes
	api := r.Group("/api")
	{
		api.POST("/login", handlers.Login)

		// Floors
		api.GET("/floors", handlers.GetFloors)

		// Nodes
		api.GET("/nodes", handlers.GetNodes)
		api.GET("/nodes/:id/qr", handlers.GenerateQR)

		// Edges
		api.GET("/edges", handlers.GetEdges)

		// Route calculation
		api.GET("/route", handlers.CalculateRoute)

		// Specialists
		api.GET("/specialists", handlers.GetSpecialists)
	}

	// Protected API Routes
	protected := r.Group("/api")
	protected.Use(middleware.AdminAuthMiddleware())
	protected.Use(middleware.AuditLogMiddleware())
	{
		// Nodes
		protected.POST("/nodes", handlers.CreateNode)
		protected.PUT("/nodes/:id", handlers.UpdateNode)
		protected.DELETE("/nodes/:id", handlers.DeleteNode)

		// Edges
		protected.POST("/edges", handlers.CreateEdge)
		protected.DELETE("/edges/:id", handlers.DeleteEdge)

		// Specialists
		protected.POST("/specialists", handlers.CreateSpecialist)
		protected.PUT("/specialists/:id", handlers.UpdateSpecialist)
		protected.DELETE("/specialists/:id", handlers.DeleteSpecialist)
	}

	// Start server
	log.Println("Starting server on :8080")
	if err := r.Run(":8080"); err != nil {
		log.Fatalf("Server failed to start: %v", err)
	}
}
