package handlers

import (
	"errors"
	"net/http"
	"strconv"

	"interactive-map/algorithm"
	"interactive-map/db"
	"interactive-map/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

func CalculateRoute(c *gin.Context) {
	startID, errA := uuid.Parse(c.Query("start"))
	endID, errB := uuid.Parse(c.Query("end"))
	if errA != nil || errB != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Valid start and end IDs are required"})
		return
	}
	stairFree := false
	if raw := c.Query("accessible"); raw != "" {
		var err error
		stairFree, err = strconv.ParseBool(raw)
		if err != nil {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid accessible value"})
			return
		}
	}
	var nodes []models.Node
	var edges []models.Edge
	if err := db.DB.WithContext(c.Request.Context()).Find(&nodes).Error; err != nil {
		writeDBError(c, err)
		return
	}
	if err := db.DB.WithContext(c.Request.Context()).Find(&edges).Error; err != nil {
		writeDBError(c, err)
		return
	}
	path, err := algorithm.FindShortestPath(c.Request.Context(), nodes, edges, startID, endID, stairFree)
	if err != nil {
		if errors.Is(err, c.Request.Context().Err()) {
			return
		}
		if err.Error() == "no path found" {
			c.JSON(http.StatusNotFound, gin.H{"error": "Маршрут не найден. Возможно, проход или лифт временно закрыт."})
			return
		}
		c.JSON(http.StatusNotFound, gin.H{"error": err.Error()})
		return
	}
	if c.Query("format") == "ids" {
		ids := make([]uuid.UUID, len(path))
		for i, node := range path {
			ids[i] = node.ID
		}
		c.JSON(http.StatusOK, ids)
		return
	}
	c.JSON(http.StatusOK, path)
}
