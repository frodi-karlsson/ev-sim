.PHONY: help build-rest build-http build-engine deploy-dev deploy-prod delete-dev delete-prod restart-dev restart-prod logs port-forward-rest port-forward-http status preview

help: ## Show this help message
	@echo "Available targets:"
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-20s %s\n", $$1, $$2}'

build-rest: ## Build rest Docker image
	docker build -f rest/Dockerfile -t rest:latest .

build-http: ## Build http Docker image
	docker build -f http/Dockerfile -t http:latest .

build-engine: ## Build engine Docker image
	docker build -f engine/Dockerfile -t engine:latest .

deploy-dev: ## Deploy to dev
	@echo "Deleting existing migration job if any..."
	-kubectl delete job migration-job -n ev-sim-dev 2>/dev/null || true
	@echo "Deploying to dev..."
	@kubectl kustomize k8s/overlays/dev | \
		kubectl apply -f -
	@echo "Waiting for migration job to complete..."
	kubectl wait --for=condition=complete job/migration-job -n ev-sim-dev --timeout=60s
	@echo "Restarting REST deployment..."
	kubectl rollout restart deployment/rest-deployment -n ev-sim-dev
	@echo "Restarting HTTP deployment..."
	kubectl rollout restart deployment/http-deployment -n ev-sim-dev
	@echo "Restarting Engine deployment..."
	kubectl rollout restart deployment engine-deployment -n ev-sim-dev
	@echo "✅ Deployed to dev!"

deploy-prod: ## Deploy to prod
	@echo "Deploying to prod is not yet supported. There is no prod."
	# @echo "Deploying to prod..."
	# @kubectl kustomize k8s/overlays/prod | \
	# 	kubectl apply -f -
	# @echo "✅ Deployed to prod!"

delete-dev: ## Delete dev deployment
	kubectl delete -k k8s/overlays/dev

restart-dev: ## Restart dev deployment
	@kubectl rollout restart deployment -n ev-sim-dev

restart-prod: ## Restart prod deployment
	@kubectl rollout restart deployment -n ev-sim-prod

delete-prod: ## Delete prod deployment
	kubectl delete -k k8s/overlays/prod

logs: ## Show logs (ENV=dev or ENV=prod)
	@ENV=$${ENV:-dev}; \
	kubectl logs -n ev-sim-$$ENV -l app=rest -f

port-forward-rest: ## Port forward to REST service (ENV=dev or ENV=prod, PORT=8001)
	@ENV=$${ENV:-dev}; \
	PORT=$${PORT:-8001}; \
	echo "Port forwarding ev-sim-$$ENV:$$PORT -> localhost:$$PORT"; \
	kubectl port-forward -n ev-sim-$$ENV svc/rest-service $$PORT:$$PORT

port-forward-http: ## Port forward to HTTP service (ENV=dev or ENV=prod, PORT=8080)
	@ENV=$${ENV:-dev}; \
    PORT=$${PORT:-8080}; \
    echo "Port forwarding ev-sim-$$ENV:$$PORT -> localhost:$$PORT"; \
    kubectl port-forward -n ev-sim-$$ENV svc/http-service $$PORT:$$PORT

status: ## Show deployment status (ENV=dev or ENV=prod)
	@ENV=$${ENV:-dev}; \
	kubectl get all -n ev-sim-$$ENV

preview: ## Preview what will be deployed (ENV=dev or ENV=prod)
	@ENV=$${ENV:-dev}; \
	kubectl kustomize k8s/overlays/$$ENV
