package copycenter_test

import (
	"testing"

	"fixture.local/copycenter"
)

func checkPrice(t *testing.T, job copycenter.Job, quote copycenter.Quote, message string) {
	t.Helper()
	gotQuote, err := copycenter.Estimate(job)
	if gotQuote != quote || err != nil {
		t.Errorf("Estimate(%+v) = %+v, %v; want %+v, nil", job, gotQuote, err, quote)
	}
	wantReceipt := copycenter.Receipt{
		SubtotalCents: quote.SubtotalCents,
		DiscountCents: quote.DiscountCents,
		TotalCents:    quote.TotalCents,
		Message:       message,
	}
	gotReceipt, err := copycenter.IssueReceipt(job)
	if gotReceipt != wantReceipt || err != nil {
		t.Errorf("IssueReceipt(%+v) = %+v, %v; want %+v, nil", job, gotReceipt, err, wantReceipt)
	}
}

func TestMinimumMonochromeOrder(t *testing.T) {
	checkPrice(t, copycenter.Job{Pages: 1},
		copycenter.Quote{SubtotalCents: 8, TotalCents: 8}, "Print order: 8 cents")
}

func TestColorWithStaplingBelowDiscountThreshold(t *testing.T) {
	checkPrice(t, copycenter.Job{Pages: 49, Color: true, Stapled: true},
		copycenter.Quote{SubtotalCents: 1235, TotalCents: 1235}, "Print order: 1235 cents")
}

func TestDiscountStartsAtFiftyWithoutDiscountingStaples(t *testing.T) {
	checkPrice(t, copycenter.Job{Pages: 50, Stapled: true},
		copycenter.Quote{SubtotalCents: 410, DiscountCents: 40, TotalCents: 370}, "Print order: 370 cents")
}

func TestColorDiscountRoundsDown(t *testing.T) {
	checkPrice(t, copycenter.Job{Pages: 51, Color: true},
		copycenter.Quote{SubtotalCents: 1275, DiscountCents: 127, TotalCents: 1148}, "Print order: 1148 cents")
}

func TestMaximumOrder(t *testing.T) {
	checkPrice(t, copycenter.Job{Pages: 500, Color: true, Stapled: true},
		copycenter.Quote{SubtotalCents: 12510, DiscountCents: 1250, TotalCents: 11260}, "Print order: 11260 cents")
}

func TestInvalidPageCounts(t *testing.T) {
	for _, pages := range []int{-1, 0, 501} {
		job := copycenter.Job{Pages: pages, Color: true, Stapled: true}
		if got, err := copycenter.Estimate(job); got != (copycenter.Quote{}) || err != copycenter.ErrInvalidPageCount {
			t.Errorf("Estimate(%+v) = %+v, %v; want zero quote and ErrInvalidPageCount", job, got, err)
		}
		if got, err := copycenter.IssueReceipt(job); got != (copycenter.Receipt{}) || err != copycenter.ErrInvalidPageCount {
			t.Errorf("IssueReceipt(%+v) = %+v, %v; want zero receipt and ErrInvalidPageCount", job, got, err)
		}
	}
}
