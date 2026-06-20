package handlers

import (
	"log"
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func GetEdges(c *gin.Context) {
	log.Println("Fetching all edges")
	var edges []models.Edge
	if err := db.DB.Find(&edges).Error; err != nil {
		log.Printf("Error fetching edges: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch edges"})
		return
	}
	c.JSON(http.StatusOK, edges)
}

func CreateEdge(c *gin.Context) {
	var edge models.Edge
	if err := c.ShouldBindJSON(&edge); err != nil {
		log.Printf("Error binding JSON for new edge: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := db.DB.Create(&edge).Error; err != nil {
		log.Printf("Error creating edge: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create edge"})
		return
	}

	log.Printf("Created edge with ID: %v", edge.ID)
	c.JSON(http.StatusCreated, edge)
}

func DeleteEdge(c *gin.Context) {
	idStr := c.Param("id")
	id, err := uuid.Parse(idStr)
	if err != nil {
		log.Printf("Invalid UUID for deleting edge: %v", idStr)
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid UUID"})
		return
	}

	if err := db.DB.Delete(&models.Edge{}, "id = ?", id).Error; err != nil {
		log.Printf("Error deleting edge %v: %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete edge"})
		return
	}

	log.Printf("Deleted edge with ID: %v", id)
	c.JSON(http.StatusOK, gin.H{"message": "Edge deleted"})
}
