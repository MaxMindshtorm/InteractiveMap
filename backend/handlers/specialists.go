package handlers

import (
	"log"
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
)

// GetSpecialists returns all specialists
func GetSpecialists(c *gin.Context) {
	log.Println("Fetching all specialists")
	var specialists []models.Specialist
	if err := db.DB.Find(&specialists).Error; err != nil {
		log.Printf("Error fetching specialists: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch specialists"})
		return
	}
	c.JSON(http.StatusOK, specialists)
}

// CreateSpecialist creates a new specialist
func CreateSpecialist(c *gin.Context) {
	var specialist models.Specialist
	if err := c.ShouldBindJSON(&specialist); err != nil {
		log.Printf("Error binding JSON for new specialist: %v", err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if err := db.DB.Create(&specialist).Error; err != nil {
		log.Printf("Error creating specialist: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create specialist"})
		return
	}
	log.Printf("Created specialist with ID: %v", specialist.ID)
	c.JSON(http.StatusCreated, specialist)
}

// UpdateSpecialist updates an existing specialist
func UpdateSpecialist(c *gin.Context) {
	id := c.Param("id")
	var specialist models.Specialist
	if err := db.DB.First(&specialist, "id = ?", id).Error; err != nil {
		log.Printf("Specialist not found for update: %v", id)
		c.JSON(http.StatusNotFound, gin.H{"error": "Specialist not found"})
		return
	}

	if err := c.ShouldBindJSON(&specialist); err != nil {
		log.Printf("Error binding JSON for updating specialist %v: %v", id, err)
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	if err := db.DB.Save(&specialist).Error; err != nil {
		log.Printf("Error saving updated specialist %v: %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update specialist"})
		return
	}
	log.Printf("Updated specialist with ID: %v", specialist.ID)
	c.JSON(http.StatusOK, specialist)
}

// DeleteSpecialist deletes a specialist
func DeleteSpecialist(c *gin.Context) {
	id := c.Param("id")
	if err := db.DB.Delete(&models.Specialist{}, "id = ?", id).Error; err != nil {
		log.Printf("Error deleting specialist %v: %v", id, err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete specialist"})
		return
	}
	log.Printf("Deleted specialist with ID: %v", id)
	c.JSON(http.StatusOK, gin.H{"message": "Specialist deleted"})
}
