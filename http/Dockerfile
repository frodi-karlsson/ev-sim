FROM golang:1.25-alpine AS builder

WORKDIR /app

COPY http/go.mod http/go.sum ./
RUN go mod download

COPY http .
RUN go build -o main

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/main .
COPY --from=builder /app/templates ./templates

EXPOSE 8080
CMD ["./main"]
