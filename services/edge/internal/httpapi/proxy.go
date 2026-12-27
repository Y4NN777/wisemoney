package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/y4nn/wisemoney/services/edge/internal/egress"
	"github.com/y4nn/wisemoney/services/edge/internal/httpjson"
	"github.com/y4nn/wisemoney/services/edge/internal/middleware"
	"github.com/y4nn/wisemoney/services/edge/internal/provider"
)

// ProxyRequest is the body of POST /v1/ai/proxy.
type ProxyRequest struct {
	// TaskType is one of the keys of provider.taskRouting (FR-AIORCH-03, ARCHITECTURE §9).
	TaskType string `json:"task_type"`

	// Payload is checked against the aggregate-only schema before it goes anywhere (INV-EGR-03a).
	Payload json.RawMessage `json:"payload"`

	// Prompt is what the user typed, kept apart from the financial context.
	Prompt string `json:"prompt,omitempty"`
}

const maxPromptRunes = 4000

type providerInput struct {
	Context json.RawMessage `json:"context"`
	Prompt  string          `json:"prompt,omitempty"`
}

// ProxyResponse is the same whichever provider answered (INV-PROXY-03).
type ProxyResponse struct {
	Content string `json:"content"`

	// Provider names who answered. Never log it beside the payload (INV-PROXY-02).
	Provider string `json:"provider"`
}

// newProxyHandler returns the handler for POST /v1/ai/proxy.
func newProxyHandler(router *provider.Router, validator *egress.Validator) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		// From the validated JWT, never from the body (INV-AUTH-04, M-AUTH-06).
		userID := middleware.UserIDFromContext(r.Context())
		if userID == "" {
			http.Error(w, `{"error":"unauthorized"}`, http.StatusUnauthorized)
			return
		}

		var req ProxyRequest
		if err := httpjson.DecodeObject(r.Body, &req); err != nil {
			var maxErr *http.MaxBytesError
			if errors.As(err, &maxErr) {
				http.Error(w, `{"error":"payload_too_large","message":"request body exceeds limit"}`, http.StatusRequestEntityTooLarge)
				return
			}
			http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
			return
		}
		if !provider.IsSupportedTaskType(req.TaskType) {
			http.Error(w, `{"error":"invalid_task_type","message":"unsupported task type"}`, http.StatusBadRequest)
			return
		}

		// INV-EGR-03a: more than aggregates is refused here, whatever the client claims.
		if err := validator.Validate(req.Payload); err != nil {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusBadRequest)
			_ = json.NewEncoder(w).Encode(map[string]string{"error": err.Error()})
			return
		}
		req.Prompt = strings.TrimSpace(req.Prompt)
		if !utf8.ValidString(req.Prompt) || utf8.RuneCountInString(req.Prompt) > maxPromptRunes {
			http.Error(w, `{"error":"invalid_prompt","message":"prompt must contain at most 4000 characters"}`, http.StatusBadRequest)
			return
		}
		providerPayload, err := json.Marshal(providerInput{Context: req.Payload, Prompt: req.Prompt})
		if err != nil {
			http.Error(w, `{"error":"invalid request body"}`, http.StatusBadRequest)
			return
		}

		resp, err := router.Dispatch(r.Context(), userID, req.TaskType, providerPayload)
		if err != nil {
			if errors.Is(err, provider.ErrUnknownTaskType) {
				http.Error(w, `{"error":"invalid_task_type","message":"unsupported task type"}`, http.StatusBadRequest)
				return
			}
			// The app works without AI: say it is unavailable, never make up an answer (INV-PROXY-04).
			http.Error(w, `{"error":"ai_unavailable","message":"AI providers are currently unavailable. Your financial data is unaffected."}`, http.StatusServiceUnavailable)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(ProxyResponse{
			Content:  resp.Content,
			Provider: resp.Provider,
		})
	}
}
