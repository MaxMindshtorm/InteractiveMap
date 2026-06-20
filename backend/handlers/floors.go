package handlers

import (
	"log"
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
)

func GetFloors(c *gin.Context) {
	log.Println("Fetching all floors")
	var floors []models.Floor
	if err := db.DB.Order("number asc").Find(&floors).Error; err != nil {
		log.Printf("Error fetching floors: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch floors"})
		return
	}
	c.JSON(http.StatusOK, floors)
}
