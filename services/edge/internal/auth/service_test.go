package auth

// Needs no database. The handlers, rotation and reuse detection need one and are not tested yet.

import (
	"strings"
	"testing"

	"github.com/y4nn/wisemoney/services/edge/internal/config"
)

// testCfg is far below the real parameters (64 MiB, 3 iterations), to stay fast.
func testCfg() *config.Config {
	return &config.Config{
		Argon2MemoryKiB:   64 * 1024, // 64 MiB — must satisfy config.Load validation
		Argon2Iterations:  3,
		Argon2Parallelism: 2,
	}
}

func testCfgFast() *config.Config {
	return &config.Config{
		Argon2MemoryKiB:   64 * 1024,
		Argon2Iterations:  3,
		Argon2Parallelism: 1,
	}
}

func TestHashAndVerify_RoundTrip(t *testing.T) {
	t.Parallel()
	cfg := testCfg()
	password := "correct-horse-battery-staple" // len > minPasswordLen

	encoded, err := hashPassword(password, cfg)
	if err != nil {
		t.Fatalf("hashPassword: unexpected error: %v", err)
	}

	ok, err := verifyPassword(password, encoded)
	if err != nil {
		t.Fatalf("verifyPassword: unexpected error: %v", err)
	}
	if !ok {
		t.Fatal("verifyPassword: expected true for correct password, got false")
	}
}

func TestHashAndVerify_WrongPassword(t *testing.T) {
	t.Parallel()
	cfg := testCfg()

	encoded, err := hashPassword("correct-horse-battery-staple", cfg)
	if err != nil {
		t.Fatalf("hashPassword: unexpected error: %v", err)
	}

	ok, err := verifyPassword("wrong-password-attempt-12345", encoded)
	if err != nil {
		t.Fatalf("verifyPassword: unexpected error: %v", err)
	}
	if ok {
		t.Fatal("verifyPassword: expected false for wrong password, got true")
	}
}

func TestHashPassword_PHCPrefix(t *testing.T) {
	t.Parallel()
	cfg := testCfgFast()

	encoded, err := hashPassword("test-password-phc-format", cfg)
	if err != nil {
		t.Fatalf("hashPassword: unexpected error: %v", err)
	}

	if !strings.HasPrefix(encoded, "$argon2id$v=19$") {
		t.Errorf("PHC string does not start with $argon2id$v=19$: %q", encoded)
	}
}

func TestHashPassword_PHCContainsConfigParams(t *testing.T) {
	t.Parallel()
	cfg := testCfgFast()

	encoded, err := hashPassword("test-password-phc-params", cfg)
	if err != nil {
		t.Fatalf("hashPassword: unexpected error: %v", err)
	}

	wantM := "m=65536"
	wantT := "t=3"
	wantP := "p=1"
	for _, want := range []string{wantM, wantT, wantP} {
		if !strings.Contains(encoded, want) {
			t.Errorf("PHC string missing %q in %q", want, encoded)
		}
	}
}

func TestHashPassword_PHCSixFields(t *testing.T) {
	t.Parallel()
	cfg := testCfgFast()

	encoded, err := hashPassword("test-password-six-fields", cfg)
	if err != nil {
		t.Fatalf("hashPassword: unexpected error: %v", err)
	}

	parts := strings.Split(encoded, "$")
	if len(parts) != 6 {
		t.Errorf("expected 6 $-delimited parts in PHC string, got %d: %q", len(parts), encoded)
	}
}

func TestHashPassword_RandomSalt(t *testing.T) {
	t.Parallel()
	cfg := testCfgFast()
	password := "same-password-different-salts"

	encoded1, err := hashPassword(password, cfg)
	if err != nil {
		t.Fatalf("hashPassword (1): unexpected error: %v", err)
	}
	encoded2, err := hashPassword(password, cfg)
	if err != nil {
		t.Fatalf("hashPassword (2): unexpected error: %v", err)
	}

	if encoded1 == encoded2 {
		t.Error("two hashes of the same password must differ (random salt)")
	}
}

func TestVerifyPassword_MalformedHash_ReturnsError(t *testing.T) {
	t.Parallel()

	cases := []struct {
		name    string
		encoded string
	}{
		{"empty", ""},
		{"wrong_algorithm", "$argon2i$v=19$m=65536,t=3,p=1$c2FsdA$aGFzaA"},
		{"wrong_version", "$argon2id$v=18$m=65536,t=3,p=1$c2FsdA$aGFzaA"},
		{"too_few_fields", "$argon2id$v=19$m=65536,t=3,p=1$c2FsdA"},
		{"bad_base64_salt", "$argon2id$v=19$m=65536,t=3,p=1$!!!$aGFzaA"},
		{"bad_base64_hash", "$argon2id$v=19$m=65536,t=3,p=1$c2FsdA$!!!"},
		{"zero_memory", "$argon2id$v=19$m=0,t=3,p=1$c2FsdA$aGFzaA"},
	}

	for _, tc := range cases {
		tc := tc
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			ok, err := verifyPassword("any-password", tc.encoded)
			if err == nil {
				t.Errorf("expected error for malformed hash %q, got ok=%v err=nil", tc.encoded, ok)
			}
			if ok {
				t.Errorf("expected ok=false for malformed hash, got true")
			}
		})
	}
}

func TestDummyPHC_Parses(t *testing.T) {
	t.Parallel()
	// An unreadable dummyPHC would make an unknown account answer 500, and cheaper parameters would show in the
	// timing (M-AUTH-03).
	cfg := testCfgFast()
	svc := NewService(cfg, nil, nil)

	memKiB, iters, par, _, _, err := parseArgon2idPHC(svc.dummyPHC)
	if err != nil {
		t.Fatalf("Service.dummyPHC failed to parse: %v", err)
	}
	if memKiB != cfg.Argon2MemoryKiB {
		t.Errorf("dummyPHC m=%d, want %d (cfg param)", memKiB, cfg.Argon2MemoryKiB)
	}
	if iters != cfg.Argon2Iterations {
		t.Errorf("dummyPHC t=%d, want %d (cfg param)", iters, cfg.Argon2Iterations)
	}
	if par != cfg.Argon2Parallelism {
		t.Errorf("dummyPHC p=%d, want %d (cfg param)", par, cfg.Argon2Parallelism)
	}
}

func TestValidateCredentialLengths_ExactlyAtBoundary(t *testing.T) {
	t.Parallel()
	pw := strings.Repeat("a", maxPasswordLen)
	if err := validateCredentialLengths("user@example.com", pw); err != nil {
		t.Errorf("expected nil for password at exactly maxPasswordLen, got %v", err)
	}
}

func TestValidateCredentialLengths_OneBeyondMaxPassword(t *testing.T) {
	t.Parallel()
	pw := strings.Repeat("a", maxPasswordLen+1)
	if err := validateCredentialLengths("user@example.com", pw); err == nil {
		t.Error("expected error for password one byte over maxPasswordLen, got nil")
	}
}

func TestValidateCredentialLengths_OversizedEmail(t *testing.T) {
	t.Parallel()
	local := strings.Repeat("a", maxEmailLen) // will push total > maxEmailLen with @x.y
	email := local + "@x.y"
	if err := validateCredentialLengths(email, "valid-password-123"); err == nil {
		t.Error("expected error for email over maxEmailLen, got nil")
	}
}

func TestValidateCredentialLengths_ExactlyAtEmailBoundary(t *testing.T) {
	t.Parallel()
	local := strings.Repeat("a", maxEmailLen-len("@x.y"))
	email := local + "@x.y"
	if len(email) != maxEmailLen {
		t.Fatalf("test setup error: email len=%d, want %d", len(email), maxEmailLen)
	}
	if err := validateCredentialLengths(email, "valid-password-123"); err != nil {
		t.Errorf("expected nil for email at exactly maxEmailLen, got %v", err)
	}
}

func TestParseArgon2Params_RejectsOversizedMemory(t *testing.T) {
	t.Parallel()
	oversized := "$argon2id$v=19$m=1048577,t=3,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA"
	_, err := verifyPassword("any", oversized)
	if err == nil {
		t.Error("expected error for oversized m param, got nil")
	}
}

func TestParseArgon2Params_RejectsOversizedIters(t *testing.T) {
	t.Parallel()
	oversized := "$argon2id$v=19$m=65536,t=65,p=1$c2FsdHNhbHRzYWx0c2FsdA$aGFzaGhhc2hoYXNoaGFzaA"
	_, err := verifyPassword("any", oversized)
	if err == nil {
		t.Error("expected error for oversized t param, got nil")
	}
}

func TestParseArgon2Params_AcceptsMaxBoundaryValues(t *testing.T) {
	t.Parallel()
	salt := make([]byte, 16)
	hash := make([]byte, 32)
	phc := encodeArgon2idPHC(salt, hash, 1<<20, 64, 1)
	_, _, _, _, _, err := parseArgon2idPHC(phc)
	if err != nil {
		t.Errorf("boundary values m=1<<20, t=64 should be accepted, got: %v", err)
	}
}
