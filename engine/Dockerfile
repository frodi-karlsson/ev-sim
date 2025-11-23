FROM golang:1.25-alpine AS builder

WORKDIR /app

COPY engine/go.mod engine/go.sum ./
RUN go mod download

COPY engine .
RUN go build -o main

FROM alpine:latest
WORKDIR /app
COPY --from=builder /app/main .

CMD ["./main"]
