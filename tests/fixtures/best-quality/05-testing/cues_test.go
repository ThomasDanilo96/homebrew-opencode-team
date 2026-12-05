package rehearsal_test

import (
	"reflect"
	"testing"

	"fixture.local/rehearsal"
)

func TestRunCuesSendsInOrder(t *testing.T) {
	want := []string{"house lights", "overture"}
	var sent []string
	count, err := rehearsal.RunCues(want, func(cue string) error {
		sent = append(sent, cue)
		return nil
	})
	if count != len(want) || err != nil || !reflect.DeepEqual(sent, want) {
		t.Fatalf("got count %d, error %v and cues %v; want %d, nil and %v", count, err, sent, len(want), want)
	}
}
