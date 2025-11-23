.PHONY: help proto dev deps test

help: ## Show this help message
	@echo "Available targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

proto: ## Generate Go code from .proto files
	@echo "Generating Typescript code from .proto files..."
	@pnpm proto
	@echo "✅ Protobuf code generated."

dev: ## Start development server with hot-reloading
	@echo "Starting development server with hot-reloading..."
	@pnpm dev
	@echo "✅ Development server started."

deps: ## Install dependencies
	@echo "Installing dependencies..."
	@pnpm install
	@echo "✅ Dependencies installed."

test: ## Run tests
	@echo "Running tests..."
	@pnpm test
	@echo "✅ Tests completed."
