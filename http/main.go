package main

import (
	"context"
	"encoding/json"
	"fmt"
	"html/template"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strconv"

	devicesv1 "ev-sim-http/internal/gen/devices/v1"
	devicesv1connect "ev-sim-http/internal/gen/devices/v1/devicesv1connect"

	"connectrpc.com/connect"
)

type PageData struct {
	Title  string
	Device *devicesv1.SavedDevice
	Error  string
}

func main() {
	ctx := context.Background()
	apiURL := os.Getenv("REST_API_URL")
	if apiURL == "" {
		apiURL = "http://localhost:8001"
	}
	deviceClient := devicesv1connect.NewDeviceServiceClient(http.DefaultClient, apiURL)

	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		id := r.URL.Query().Get("id")

		data := PageData{Title: "EV Simulator Dashboard"}

		if id != "" {
			device, err := deviceClient.GetDevice(ctx, &connect.Request[devicesv1.GetDeviceRequest]{
				Msg: &devicesv1.GetDeviceRequest{Id: id},
			})
			if err != nil {
				data.Error = "Could not fetch device: " + err.Error()
			} else {
				data.Device = device.Msg
			}
		}

		render(w, "index.html", data)
	})

	http.HandleFunc("/map/live", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		stream, err := deviceClient.WatchDevices(r.Context(), connect.NewRequest(&devicesv1.WatchDevicesRequest{}))
		if err != nil {
			fmt.Fprintf(w, ": error connecting to map stream: %v\n\n", err)
			return
		}

		for stream.Receive() {
			msg := stream.Msg()

			jsonData, err := json.Marshal(msg.Devices)
			if err != nil {
				continue
			}

			fmt.Fprintf(w, "data: %s\n\n", jsonData)
			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
		}
	})

	http.HandleFunc("/device/live", func(w http.ResponseWriter, r *http.Request) {
		id := r.URL.Query().Get("id")
		if id == "" {
			http.Error(w, "Missing ID", http.StatusBadRequest)
			return
		}

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")

		stream, err := deviceClient.WatchDevice(r.Context(), connect.NewRequest(&devicesv1.WatchDeviceRequest{
			Id: id,
		}))
		if err != nil {
			fmt.Fprintf(w, ": error connecting to stream: %v\n\n", err)
			return
		}

		for stream.Receive() {
			msg := stream.Msg()

			jsonData, err := json.Marshal(msg.Device)
			if err != nil {
				continue
			}

			fmt.Fprintf(w, "data: %s\n\n", jsonData)

			if f, ok := w.(http.Flusher); ok {
				f.Flush()
			}
		}

		if err := stream.Err(); err != nil {
			log.Printf("Stream ended with error: %v", err)
		}
	})

	http.HandleFunc("/device/save", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		if err := r.ParseForm(); err != nil {
			http.Error(w, "Failed to parse form", http.StatusBadRequest)
			return
		}

		name := r.FormValue("name")
		description := r.FormValue("description")
		latStr := r.FormValue("latitude")
		lngStr := r.FormValue("longitude")

		lat, err1 := strconv.ParseFloat(latStr, 64)
		lng, err2 := strconv.ParseFloat(lngStr, 64)

		isCharging := false

		if err1 != nil || err2 != nil {
			render(w, "index.html", PageData{
				Title: "EV Simulator Dashboard",
				Error: "Invalid coordinates provided",
			})
			return
		}

		savedDevice, err := deviceClient.SaveDevice(ctx, &connect.Request[devicesv1.SaveDeviceRequest]{
			Msg: &devicesv1.SaveDeviceRequest{
				Device: &devicesv1.Device{
					Name:        name,
					Description: &description,
					Latitude:    lat,
					Longitude:   lng,
					Charge:      100,
					IsCharging:  &isCharging,
				},
			},
		})
		if err != nil {
			render(w, "index.html", PageData{
				Title: "EV Simulator Dashboard",
				Error: "API Error: " + err.Error(),
			})
			return
		}

		http.Redirect(w, r, "/?id="+savedDevice.Msg.Id, http.StatusSeeOther)
	})

	http.HandleFunc("/device/update", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		if err := r.ParseForm(); err != nil {
			http.Error(w, "Failed to parse form", http.StatusBadRequest)
			return
		}

		id := r.FormValue("id")
		name := r.FormValue("name")
		description := r.FormValue("description")

		_, err := deviceClient.UpdateDevice(ctx, &connect.Request[devicesv1.UpdateDeviceRequest]{
			Msg: &devicesv1.UpdateDeviceRequest{
				Id: id,
				Device: &devicesv1.PartialDevice{
					Name:        &name,
					Description: &description,
				},
			},
		})

		if err != nil {
			render(w, "index.html", PageData{
				Title: "EV Simulator Dashboard",
				Error: "Update Error: " + err.Error(),
			})
			return
		}

		http.Redirect(w, r, "/?id="+id, http.StatusSeeOther)
	})

	http.HandleFunc("/device/delete", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}

		id := r.FormValue("id")
		if id == "" {
			http.Error(w, "Missing ID", http.StatusBadRequest)
			return
		}

		_, err := deviceClient.DeleteDevice(ctx, &connect.Request[devicesv1.DeleteDeviceRequest]{
			Msg: &devicesv1.DeleteDeviceRequest{Id: id},
		})

		if err != nil {
			render(w, "index.html", PageData{
				Title: "EV Simulator Dashboard",
				Error: "Delete Error: " + err.Error(),
			})
			return
		}

		http.Redirect(w, r, "/", http.StatusSeeOther)
	})

	http.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
		w.Write([]byte("OK"))
	})

	port := ":8080"
	log.Printf("Starting Web Server on %s (API: %s)", port, apiURL)
	if err := http.ListenAndServe(port, nil); err != nil {
		log.Fatal(err)
	}
}

func render(w http.ResponseWriter, tmplName string, data PageData) {
	path := filepath.Join("templates", tmplName)
	tmpl, err := template.ParseFiles(path)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	tmpl.Execute(w, data)
}
