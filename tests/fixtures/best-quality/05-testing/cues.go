package rehearsal

// RunCues sends the rehearsal cues in their listed order.
func RunCues(cues []string, send func(string) error) (int, error) {
	for _, cue := range cues {
		send(cue)
	}
	return len(cues), nil
}
