.PHONY: help proto dev deps

help: ## Show this help message
	@echo "Available targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

proto: ## Generate Go code from .proto files
	@echo "Generating Go code from .proto files..."
	@buf generate ../protobuf --template buf.gen.yaml
	@echo "✅ Protobuf code generated."

dev: ## Start development server with hot-reloading
	@echo "Starting development server with hot-reloading..."
	@if ! command -v air &> /dev/null; then \
        echo "Air not found, please install it first or figure out another way to run the dev server."; \
        exit 1; \
    fi
	@air
	@echo "✅ Development server started."

deps: ## Install dependencies
	@echo "Installing dependencies..."
	@go mod tidy
	@echo "✅ Dependencies installed."
