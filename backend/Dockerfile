FROM golang:alpine AS builder

WORKDIR /app

# Install build dependencies
RUN apk add --no-cache gcc musl-dev

# Copy go mod and sum files
COPY go.mod go.sum ./

# Download all dependencies
RUN go mod download

# Copy source code
COPY . .

# Build the application
RUN CGO_ENABLED=1 GOOS=linux go build -o /app/server main.go

# Minimal image for running
FROM alpine:latest

WORKDIR /app

# Copy the pre-built binary
COPY --from=builder /app/server .

# Expose port
EXPOSE 8080

# Command to run the executable
CMD ["./server"]
