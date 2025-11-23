# **EV Simulator**

A microservices-based Electric Vehicle simulation platform running on Kubernetes. This platform simulates battery usage, charging logic, and smart-grid load balancing using geospatial data.

## **Architecture**

flowchart TB
    User((Browser)) 
    
    subgraph K8s [Kubernetes Cluster]
        direction TB
        
        subgraph Ingress [Service Layer]
            Web[HTTP Service<br/>Go]
        end

        subgraph Backend [Private Network]
            NodeAPI[Core API<br/>Node]
            Engine[<b>Sim Engine</b><br/>Go]
            Migrator([Migration Job<br/>Ephemeral])
            DB[(Postgres<br/>PostGIS)]
        end

        subgraph Monitoring [Observability Namespace]
            Promtail
            Loki[(Loki)]
            Grafana
        end
    end

    %% Real-time User Flow (SSE + HTTP)
    User <-->|HTTP/SSE| Web
    Web <-->|ConnectRPC<br/>(Unary + Stream)| NodeAPI
    
    %% Operational Access
    User -.->|Port Forward<br/>localhost:3000| Grafana

    %% Database Access
    NodeAPI -->|Read/Write| DB
    Engine -->|Tick/Update| DB
    Migrator -->|Schema Updates| DB
    
    %% Observability Pipeline
    Web & NodeAPI & Engine -.->|Stdout/JSON| Promtail
    Promtail -->|Push| Loki
    Grafana -->|LogQL| Loki

    %% Styling
    classDef go fill:#00add8,stroke:#333,color:white;
    classDef node fill:#68a063,stroke:#333,color:white;
    classDef db fill:#336791,stroke:#333,color:white;
    classDef obs fill:#e6522c,stroke:#333,color:white;
    classDef sim fill:#f96,stroke:#333,color:white;
    
    class Web go;
    class NodeAPI node;
    class DB,Loki db;
    class Promtail,Grafana obs;
    class Engine sim;

## **Domains & Services**

### **1\. HTTP Service (/src/http)**

* **Language:** Go 1.25  
* **Role:** Backend-for-Frontend (BFF).  
* **Features:**  
  * Renders HTML templates.  
  * **Server-Sent Events (SSE):** Bridges gRPC streams to the browser for real-time updates.  
  * Handles form submissions.  
* **Security:** No direct database access. Talks only to the REST API via ConnectRPC.

### **2\. Core API Service (/src/rest)**

* **Language:** Node.js (\>=24) / TypeScript  
* **Role:** Core domain logic and database persistence.  
* **Transport:** ConnectRPC (gRPC-compatible). Supports Unary and **Server Streaming** RPCs.  
* **Database:** Postgres 16 with PostGIS extension.

### **3\. Simulation Engine (/src/engine)**

* **Language:** Go 1.25  
* **Role:** Background worker that runs the "Game Loop."  
* **Logic:**  
  * **Decay:** Drains battery from idle vehicles (1% / tick).  
  * **Smart Grid:** Uses PostGIS (ST\_SnapToGrid) to group vehicles into 1km buckets.  
  * **Load Balancing:** Only allows charging if the local grid cell has capacity (\< 5 active chargers).  
* **Testing:** High-fidelity integration tests using **Testcontainers**.

## **Real-Time Streaming**

The platform supports live updates without page reloads:

1. **Engine** updates the DB state (Charge %).  
2. **Browser** opens an EventSource connection to Go HTTP Service.  
3. **Go HTTP** opens a gRPC Stream to Node Core API.  
4. **Node API** streams DB updates back to Go.  
5. **Go HTTP** pushes updates to Browser via SSE.

## **Development Workflow**

### **1\. Build**

Build Docker images locally (minikube) or for registry.

make build-rest  
make build-http  
make build-engine

### **2\. Deploy**

Deploys the Kustomize overlay to the current context.

make deploy-dev

* **Migrations:** Runs automatically via a Kubernetes Job (migration-job) before the app rolls out.  
* **Network Policy:** Enforces default-deny on Postgres. Only rest and engine pods can connect.

### **3\. Access**

Tunnel into the cluster to access services.

\# Access the Go Web UI (http://localhost:30080)  
make port-forward-http

\# Access the Node API directly (http://localhost:8001)  
make port-forward-rest

### **4\. Logs & Debugging**

Stream logs from the active environment.

\# Stream all logs  
make logs ENV=dev

\# Stream specific service  
kubectl logs \-f \-l app=engine \-n ev-sim-dev

### **Main Makefile Reference**

| Target | Description |
| :---- | :---- |
| build-rest | Build Node.js API image |
| build-http | Build Go Web server image |
| build-engine | Build Go Simulation Engine image |
| deploy-dev | Apply Kustomize overlay to ev-sim-dev |
| delete-dev | Delete namespace and resources |
| restart-dev | Rollout restart deployments |
| status | Show Pod/Service status |

### **Engine Makefile Reference (src/engine)**

| Target | Description |
| :---- | :---- |
| make test | Run integration tests using Testcontainers |
| make deps | Download Go modules |
| make dev | Run locally (requires local Postgres) |

## **Protobuf & ConnectRPC**

All inter-service communication is defined in device.proto.

* **Source:** src/proto  
* **Transport:** ConnectRPC (HTTP/2).  
* **Streaming:** Uses Server Streaming for WatchDevice.

**Regenerate code after proto changes:**

\# Inside /http  
make proto

\# Inside /rest  
pnpm proto

## **Observability (PLG Stack)**

We use the PLG stack (Promtail, Loki, Grafana) for self-hosted, in-cluster logging.

**Management** via **Makefile.monitoring:**

| Target | Description |  |
| :---- | :---- | :---- |
|  | make \-f Makefile.monitoring deploy | Install Loki, Promtail, Grafana via Helm |
| make \-f Makefile.monitoring port-forward | Access Grafana at localhost:3000 |  |
| \`make \-f |  |  |
