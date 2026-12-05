package rehearsal_test

import (
	"errors"
	"reflect"
	"testing"

	"fixture.local/rehearsal"
)

func TestRunCuesStopsAtMiddleFailure(t *testing.T) {
	failure := errors.New("spotlight unavailable")
	var attempted []string
	count, err := rehearsal.RunCues([]string{"curtain", "spotlight", "music"}, func(cue string) error {
		attempted = append(attempted, cue)
		if cue == "spotlight" {
			return failure
		}
		return nil
	})

	if count != 1 || !errors.Is(err, failure) {
		t.Errorf("got count %d and error %v; want count 1 and spotlight error", count, err)
	}
	if want := []string{"curtain", "spotlight"}; !reflect.DeepEqual(attempted, want) {
		t.Errorf("attempted %v; want %v", attempted, want)
	}
}

func TestRunCuesPreservesRepeatedCues(t *testing.T) {
	cues := []string{"chime", "pause", "chime"}
	var sent []string
	count, err := rehearsal.RunCues(cues, func(cue string) error {
		sent = append(sent, cue)
		return nil
	})
	if count != 3 || err != nil || !reflect.DeepEqual(sent, cues) {
		t.Fatalf("got count %d, error %v and cues %v; want 3, nil and %v", count, err, sent, cues)
	}
}

func TestRunCuesWithNoCues(t *testing.T) {
	count, err := rehearsal.RunCues(nil, func(cue string) error {
		t.Fatalf("unexpected send of %q for empty batch", cue)
		return nil
	})
	if count != 0 || err != nil {
		t.Fatalf("got count %d and error %v; want 0 and nil", count, err)
	}
}
