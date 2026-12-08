package main

import (
	"testing"
	"time"
)

func TestPercentile(t *testing.T) {
	var r result
	for i := 1; i <= 100; i++ {
		r.durations = append(r.durations, time.Duration(i)*time.Millisecond)
	}
	for p, want := range map[float64]time.Duration{50: 50, 95: 95, 99: 99, 100: 100, 1: 1} {
		if got := r.percentile(p); got != want*time.Millisecond {
			t.Errorf("p%v = %v, ждали %v", p, got, want*time.Millisecond)
		}
	}
	if (&result{}).percentile(95) != 0 {
		t.Error("пустой замер — 0")
	}
	one := result{durations: []time.Duration{7}}
	if one.percentile(50) != 7 || one.percentile(99) != 7 {
		t.Error("один замер — он же любой перцентиль")
	}
}

func TestParseFlags(t *testing.T) {
	o, err := parseFlags([]string{"-api", "http://localhost:8102/", "-users", "a@x, b@x", "-c", "1,10"})
	if err != nil {
		t.Fatal(err)
	}
	if o.api != "http://localhost:8102" || len(o.users) != 2 || o.users[1] != "b@x" || len(o.conc) != 2 || o.conc[1] != 10 {
		t.Errorf("флаги: %+v", o)
	}
	for _, args := range [][]string{
		{}, {"-users", "a@x", "-c", "0"}, {"-users", "a@x", "-c", "x"}, {"-users", "a@x", "-api", "localhost"}, {"-users", "a@x", "-n", "0"},
	} {
		if _, err := parseFlags(args); err == nil {
			t.Errorf("%v: ждали ошибку", args)
		}
	}
}
