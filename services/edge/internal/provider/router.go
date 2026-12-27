package provider

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/y4nn/wisemoney/services/edge/internal/config"
)

// ErrUnknownTaskType is the client's mistake, not a provider outage.
var ErrUnknownTaskType = errors.New("unknown task type")

const (
	defaultProviderAttemptTimeout  = 20 * time.Second
	defaultProviderDispatchTimeout = 55 * time.Second
)

// taskRouting gives the providers of each task, in the order they are tried. One without an API key is
// skipped.
var taskRouting = map[string][]string{
	"reasoning":      {"openrouter", "gemini", "deepseek"},
	"classification": {"openrouter", "gemini", "deepseek"},
	"teaching":       {"openrouter", "gemini", "deepseek"},
	"summarization":  {"openrouter", "gemini", "deepseek"},
}

func IsSupportedTaskType(taskType string) bool {
	_, ok := taskRouting[taskType]
	return ok
}

// Router tries the providers of a task in order.
type Router struct {
	providers       map[string]Provider
	attemptTimeout  time.Duration
	dispatchTimeout time.Duration
}

func NewRouter(cfg *config.Config) *Router {
	r := &Router{
		providers:       make(map[string]Provider),
		attemptTimeout:  defaultProviderAttemptTimeout,
		dispatchTimeout: defaultProviderDispatchTimeout,
	}
	if cfg.OpenRouterAPIKey != "" {
		r.providers["openrouter"] = NewOpenRouterAdapter(cfg)
	}
	if cfg.GeminiAPIKey != "" {
		r.providers["gemini"] = NewGeminiAdapter(cfg)
	}
	if cfg.DeepSeekAPIKey != "" {
		r.providers["deepseek"] = NewDeepSeekAdapter(cfg)
	}
	return r
}

// Dispatch returns the first answer. userID is not used to choose a provider.
func (r *Router) Dispatch(ctx context.Context, userID, taskType string, payload json.RawMessage) (*NormalizedResponse, error) {
	chain, ok := taskRouting[taskType]
	if !ok {
		return nil, fmt.Errorf("provider: %w %q", ErrUnknownTaskType, taskType)
	}

	dispatchTimeout := r.dispatchTimeout
	if dispatchTimeout <= 0 {
		dispatchTimeout = defaultProviderDispatchTimeout
	}
	dispatchCtx, cancelDispatch := context.WithTimeout(ctx, dispatchTimeout)
	defer cancelDispatch()

	var lastErr error
	for _, name := range chain {
		p, found := r.providers[name]
		if !found {
			continue
		}

		attemptTimeout := r.attemptTimeout
		if attemptTimeout <= 0 {
			attemptTimeout = defaultProviderAttemptTimeout
		}
		attemptCtx, cancel := context.WithTimeout(dispatchCtx, attemptTimeout)
		resp, err := p.Dispatch(attemptCtx, taskType, payload)
		cancel()
		if err == nil {
			return resp, nil
		}
		if ctx.Err() != nil {
			return nil, fmt.Errorf("provider: request cancelled: %w", ctx.Err())
		}

		// Another provider would refuse a bad request too: only an unavailable one is worth replacing.
		if errors.Is(err, ErrProviderUnavailable) {
			lastErr = err
			continue
		}

		return nil, fmt.Errorf("provider %s: %w", name, err)
	}

	if lastErr == nil {
		lastErr = ErrProviderUnavailable
	}
	return nil, fmt.Errorf("provider: all providers unavailable for task %q: %w", taskType, lastErr)
}
