package handlers

import (
	"log"
	"net/http"
	"strconv"

	"interactive-map/algorithm"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func CalculateRoute(c *gin.Context) {
	startStr := c.Query("start")
	endStr := c.Query("end")
	accessibleStr := c.Query("accessible")

	log.Printf("Calculating route from %s to %s (accessible: %s)", startStr, endStr, accessibleStr)

	startID, err := uuid.Parse(startStr)
	if err != nil {
		log.Printf("Invalid start UUID: %v", startStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid start UUID"})
		return
	}

	endID, err := uuid.Parse(endStr)
	if err != nil {
		log.Printf("Invalid end UUID: %v", endStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid end UUID"})
		return
	}

	accessible, _ := strconv.ParseBool(accessibleStr)

	var nodes []models.Node
	var edges []models.Edge

	if err := db.DB.Find(&nodes).Error; err != nil {
		log.Printf("Error fetching nodes for route calculation: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch nodes"})
		return
	}
	if err := db.DB.Find(&edges).Error; err != nil {
		log.Printf("Error fetching edges for route calculation: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch edges"})
		return
	}

	path, err := algorithm.FindShortestPath(nodes, edges, startID, endID, accessible)
	if err != nil {
		log.Printf("Error finding shortest path: %v", err)
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}

	log.Printf("Successfully calculated route from %s to %s", startStr, endStr)
	c.JSON(http.StatusOK, path)
}
