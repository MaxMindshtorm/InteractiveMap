package models

import (
	"time"

	"github.com/google/uuid"
	"gorm.io/gorm"
)

type Floor struct {
	ID        uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	Number    int    `gorm:"uniqueIndex;not null" json:"number"`
	Name      string `gorm:"size:50;not null" json:"name"`
	ImagePath string `gorm:"size:255;not null" json:"imagePath"`
}

type Node struct {
	ID              uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	FloorID         int       `gorm:"not null" json:"floorId"`
	Floor           Floor     `gorm:"foreignKey:FloorID;references:Number;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"-"`
	Name            string    `gorm:"size:100;not null" json:"name"`
	Type            string    `gorm:"size:20;not null" json:"type"`   // 'cabinet', 'reception', 'turn', 'stairs', 'elevator'
	Triage          string    `gorm:"size:20" json:"triage"`          // red, yellow, green
	CareType        string    `gorm:"size:32" json:"careType"`        // red, green, blue, purple, pediatrics, radiology, functional_diagnostics
	PatientCategory string    `gorm:"size:20" json:"patientCategory"` // adult, child
	X               float64   `gorm:"not null" json:"x"`              // Percentage 0-100
	Y               float64   `gorm:"not null" json:"y"`              // Percentage 0-100
	CreatedAt       time.Time `gorm:"autoCreateTime" json:"createdAt"`
}

type Edge struct {
	ID       uuid.UUID `gorm:"type:uuid;primaryKey;default:gen_random_uuid()" json:"id"`
	NodeAID  uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_nodes" json:"nodeAId"`
	NodeBID  uuid.UUID `gorm:"type:uuid;not null;uniqueIndex:idx_nodes" json:"nodeBId"`
	NodeA    Node      `gorm:"foreignKey:NodeAID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"-"`
	NodeB    Node      `gorm:"foreignKey:NodeBID;constraint:OnUpdate:CASCADE,OnDelete:CASCADE;" json:"-"`
	Weight   float64   `gorm:"not null" json:"weight"`
	Kind     string    `gorm:"size:20;not null;default:walk" json:"kind"`
	IsActive bool      `gorm:"not null" json:"isActive"`
}

type Specialist struct {
	ID         uint      `gorm:"primaryKey;autoIncrement" json:"id"`
	NodeID     uuid.UUID `gorm:"type:uuid;not null" json:"nodeId"`
	LastName   string    `gorm:"not null" json:"lastName"`
	FirstName  string    `gorm:"not null" json:"firstName"`
	MiddleName string    `gorm:"not null" json:"middleName"`
	Specialty  string    `gorm:"not null" json:"specialty"`
}

type Admin struct {
	ID                uint   `gorm:"primaryKey;autoIncrement" json:"id"`
	Name              string `gorm:"uniqueIndex;not null" json:"name"`
	Role              string `gorm:"not null" json:"role"`
	PasswordHash      string `gorm:"not null" json:"-"`
	CredentialVersion uint   `gorm:"not null" json:"-"`
}

// BeforeCreate hook to ensure UUIDs are generated if missing
func (n *Node) BeforeCreate(tx *gorm.DB) (err error) {
	if n.ID == uuid.Nil {
		n.ID = uuid.New()
	}
	return
}

func (e *Edge) BeforeCreate(tx *gorm.DB) (err error) {
	if e.ID == uuid.Nil {
		e.ID = uuid.New()
	}
	return
}
