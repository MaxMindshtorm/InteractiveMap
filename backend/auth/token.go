package auth

import (
	"errors"
	"strconv"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type Claims struct {
	Role              string `json:"role"`
	CredentialVersion uint   `json:"ver"`
	jwt.RegisteredClaims
}

type Service struct {
	Secret           []byte
	Issuer, Audience string
}

func (s Service) Issue(id uint, role string, credentialVersion uint) (string, error) {
	now := time.Now()
	claims := Claims{Role: role, CredentialVersion: credentialVersion, RegisteredClaims: jwt.RegisteredClaims{
		Issuer: s.Issuer, Audience: jwt.ClaimStrings{s.Audience}, Subject: strconv.FormatUint(uint64(id), 10),
		IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(8 * time.Hour)),
	}}
	return jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString(s.Secret)
}

func (s Service) Parse(raw string) (*Claims, error) {
	claims := &Claims{}
	token, err := jwt.ParseWithClaims(raw, claims, func(token *jwt.Token) (any, error) { return s.Secret, nil },
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}), jwt.WithExpirationRequired(),
		jwt.WithIssuedAt(), jwt.WithIssuer(s.Issuer), jwt.WithAudience(s.Audience))

	if err != nil || !token.Valid || claims.IssuedAt == nil || claims.Role == "" || claims.CredentialVersion == 0 {
		return nil, errors.New("invalid token")
	}

	id, err := strconv.ParseUint(claims.Subject, 10, 64)

	if err != nil || id == 0 {
		return nil, errors.New("invalid subject")
	}
	return claims, nil
}
