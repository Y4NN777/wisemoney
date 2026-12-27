FROM golang:1.26.12-bookworm AS builder

WORKDIR /src

# A Go version mismatch must fail here, not download another toolchain.
ENV GOTOOLCHAIN=local

# Dependencies first, so a change of code alone keeps this layer.
COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build \
    -trimpath \
    -ldflags="-s -w" \
    -o /edge \
    ./cmd/edge

# No shell, no package manager, not root (M-PROXY-02).
FROM gcr.io/distroless/static-debian12:nonroot

EXPOSE 8080

COPY --from=builder /edge /edge

ENTRYPOINT ["/edge"]
