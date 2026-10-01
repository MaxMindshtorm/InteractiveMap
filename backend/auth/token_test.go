package auth

import (
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestParseRejectsInvalidTokens(t *testing.T) {
	s := Service{Secret: []byte("0123456789abcdef0123456789abcdef"), Issuer: "map", Audience: "admin"}
	valid, err := s.Issue(42, "admin", 3)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.Parse(valid); err != nil {
		t.Fatal(err)
	}
	now := time.Now()
	base := Claims{Role: "admin", CredentialVersion: 3, RegisteredClaims: jwt.RegisteredClaims{Issuer: "map", Audience: jwt.ClaimStrings{"admin"}, Subject: "42", IssuedAt: jwt.NewNumericDate(now), ExpiresAt: jwt.NewNumericDate(now.Add(time.Hour))}}
	sign := func(method jwt.SigningMethod, c Claims, key []byte) string {
		token, err := jwt.NewWithClaims(method, c).SignedString(key)
		if err != nil {
			t.Fatal(err)
		}
		return token
	}
	cases := map[string]string{
		"wrong algorithm": sign(jwt.SigningMethodHS384, base, s.Secret),
		"forged":          sign(jwt.SigningMethodHS256, base, []byte("different-secret-different-secret")),
	}
	noExpiry := base
	noExpiry.ExpiresAt = nil
	cases["missing exp"] = sign(jwt.SigningMethodHS256, noExpiry, s.Secret)
	expired := base
	expired.ExpiresAt = jwt.NewNumericDate(now.Add(-time.Hour))
	cases["expired"] = sign(jwt.SigningMethodHS256, expired, s.Secret)
	wrongIssuer := base
	wrongIssuer.Issuer = "other"
	cases["issuer"] = sign(jwt.SigningMethodHS256, wrongIssuer, s.Secret)
	wrongAudience := base
	wrongAudience.Audience = jwt.ClaimStrings{"other"}
	cases["audience"] = sign(jwt.SigningMethodHS256, wrongAudience, s.Secret)
	noSubject := base
	noSubject.Subject = ""
	cases["subject"] = sign(jwt.SigningMethodHS256, noSubject, s.Secret)
	noVersion := base
	noVersion.CredentialVersion = 0
	cases["credential version"] = sign(jwt.SigningMethodHS256, noVersion, s.Secret)
	for name, raw := range cases {
		t.Run(name, func(t *testing.T) {
			if _, err := s.Parse(raw); err == nil {
				t.Fatal("accepted invalid token")
			}
		})
	}
}
