package copycenter

import (
	"errors"
	"fmt"
)

var ErrInvalidPageCount = errors.New("page count must be between 1 and 500")

type Job struct {
	Pages   int
	Color   bool
	Stapled bool
}

type Quote struct {
	SubtotalCents int
	DiscountCents int
	TotalCents    int
}

type Receipt struct {
	SubtotalCents int
	DiscountCents int
	TotalCents    int
	Message       string
}

func Estimate(job Job) (Quote, error) {
	if job.Pages < 1 || job.Pages > 500 {
		return Quote{}, ErrInvalidPageCount
	}

	rate := 8
	if job.Color {
		rate = 25
	}
	pageCharge := job.Pages * rate
	subtotal := pageCharge
	if job.Stapled {
		subtotal += 10
	}
	discount := 0
	if job.Pages >= 50 {
		discount = pageCharge / 10
	}
	return Quote{
		SubtotalCents: subtotal,
		DiscountCents: discount,
		TotalCents:    subtotal - discount,
	}, nil
}

func IssueReceipt(job Job) (Receipt, error) {
	if job.Pages < 1 || job.Pages > 500 {
		return Receipt{}, ErrInvalidPageCount
	}

	rate := 8
	if job.Color {
		rate = 25
	}
	pageCharge := job.Pages * rate
	subtotal := pageCharge
	if job.Stapled {
		subtotal += 10
	}
	discount := 0
	if job.Pages >= 50 {
		discount = pageCharge / 10
	}
	total := subtotal - discount
	return Receipt{
		SubtotalCents: subtotal,
		DiscountCents: discount,
		TotalCents:    total,
		Message:       fmt.Sprintf("Print order: %d cents", total),
	}, nil
}
