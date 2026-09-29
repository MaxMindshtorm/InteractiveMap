package config

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	DBHost, DBUser, DBPassword, DBName                        string
	DBPort                                                    int
	JWTSecret, JWTIssuer, JWTAudience                         string
	AdminPasswordFile, FloorAssetsDir                         string
	PublicBaseURL                                             *url.URL
	CORSOrigins                                               []string
	TrustedProxies                                            []string
	ReadHeaderTimeout, ReadTimeout, WriteTimeout, IdleTimeout time.Duration
	DevMode                                                   bool
}

func Load() (Config, error) {
	c := Config{
		DBHost: os.Getenv("DB_HOST"), DBUser: os.Getenv("DB_USER"),
		DBPassword: os.Getenv("DB_PASSWORD"), DBName: os.Getenv("DB_NAME"),
		JWTSecret: os.Getenv("JWT_SECRET"), JWTIssuer: os.Getenv("JWT_ISSUER"),
		JWTAudience: os.Getenv("JWT_AUDIENCE"), AdminPasswordFile: os.Getenv("ADMIN_PASSWORD_FILE"),
		FloorAssetsDir: os.Getenv("FLOOR_ASSETS_DIR"),
		DevMode:        os.Getenv("DEV_MODE") == "true",
	}
	for key, value := range map[string]string{"DB_HOST": c.DBHost, "DB_USER": c.DBUser, "DB_PASSWORD": c.DBPassword, "DB_NAME": c.DBName, "JWT_ISSUER": c.JWTIssuer, "JWT_AUDIENCE": c.JWTAudience, "ADMIN_PASSWORD_FILE": c.AdminPasswordFile, "FLOOR_ASSETS_DIR": c.FloorAssetsDir} {
		if strings.TrimSpace(value) == "" {
			return Config{}, fmt.Errorf("%s is required", key)
		}
	}
	port, err := strconv.Atoi(os.Getenv("DB_PORT"))
	if err != nil || port < 1 || port > 65535 {
		return Config{}, errors.New("DB_PORT must be between 1 and 65535")
	}
	c.DBPort = port
	if len(c.JWTSecret) < 32 || strings.TrimSpace(c.JWTSecret) == "" || strings.Contains(strings.ToLower(c.JWTSecret), "change-me") {
		return Config{}, errors.New("JWT_SECRET must be at least 32 characters and not a placeholder")
	}
	characters := map[rune]bool{}
	for _, ch := range c.JWTSecret {
		characters[ch] = true
	}
	if len(characters) < 12 || (len(c.JWTSecret)%2 == 0 && c.JWTSecret[:len(c.JWTSecret)/2] == c.JWTSecret[len(c.JWTSecret)/2:]) || strings.Contains(strings.ToLower(c.JWTSecret), "generate_before_run") {
		return Config{}, errors.New("JWT_SECRET is too predictable")
	}
	base, err := url.Parse(os.Getenv("PUBLIC_BASE_URL"))
	if err != nil || base == nil || base.Host == "" || (base.Scheme != "http" && base.Scheme != "https") || base.User != nil || base.RawQuery != "" || base.Fragment != "" || (base.Path != "" && base.Path != "/") {
		return Config{}, errors.New("PUBLIC_BASE_URL must be an absolute HTTP(S) URL without credentials, query or fragment")
	}
	if !c.DevMode && base.Scheme != "https" {
		return Config{}, errors.New("PUBLIC_BASE_URL must use HTTPS outside DEV_MODE")
	}
	c.PublicBaseURL = base
	if proxies := strings.TrimSpace(os.Getenv("TRUSTED_PROXIES")); proxies != "" {
		for _, proxy := range strings.Split(proxies, ",") {
			c.TrustedProxies = append(c.TrustedProxies, strings.TrimSpace(proxy))
		}
	}
	if origins := strings.TrimSpace(os.Getenv("CORS_ORIGINS")); origins != "" {
		for _, origin := range strings.Split(origins, ",") {
			origin = strings.TrimSpace(origin)
			parsed, err := url.Parse(origin)
			if err != nil || parsed.Host == "" || (parsed.Scheme != "https" && (!c.DevMode || parsed.Scheme != "http")) || parsed.Path != "" || parsed.RawQuery != "" || parsed.Fragment != "" {
				return Config{}, errors.New("CORS_ORIGINS must contain valid origins")
			}
			c.CORSOrigins = append(c.CORSOrigins, origin)
		}
	}
	for _, item := range []struct {
		key    string
		target *time.Duration
	}{
		{"HTTP_READ_HEADER_TIMEOUT", &c.ReadHeaderTimeout}, {"HTTP_READ_TIMEOUT", &c.ReadTimeout},
		{"HTTP_WRITE_TIMEOUT", &c.WriteTimeout}, {"HTTP_IDLE_TIMEOUT", &c.IdleTimeout},
	} {
		value, err := time.ParseDuration(os.Getenv(item.key))
		if err != nil || value <= 0 {
			return Config{}, fmt.Errorf("%s must be a positive duration", item.key)
		}
		*item.target = value
	}
	return c, nil
}
