package handlers

import (
	"log/slog"
	"net/http"

	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
)

func GetFloors(c *gin.Context) {
	slog.Info("Fetching floors")
	var floors []models.Floor
	if err := db.DB.Order("number asc").Find(&floors).Error; err != nil {
		slog.Error("Failed to fetch floors", "error", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch floors"})
		return
	}
	c.JSON(http.StatusOK, floors)
}
