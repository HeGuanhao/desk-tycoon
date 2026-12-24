package main

import (
	"io/fs"
	"net"
	"reflect"
	"testing"
)

func TestInviteAddresses(t *testing.T) {
	all := []lanAdapter{
		{"VMware Network Adapter VMnet1", net.ParseIP("192.168.87.1")},
		{"vEthernet (Default Switch)", net.ParseIP("172.23.80.1")},
		{"以太网", net.ParseIP("10.8.0.9")},
		{"VirtualBox Host-Only Network", net.ParseIP("169.254.1.9")},
		{"Wi-Fi", net.ParseIP("10.8.0.9")},
		{"Loopback", net.ParseIP("127.0.0.1")},
		{"WAN", net.ParseIP("203.0.113.18")},
	}
	for _, tc := range []struct {
		host string
		want []string
	}{
		{"::", []string{"http://10.8.0.9:18767", "http://192.168.87.1:18767", "http://172.23.80.1:18767"}},
		{"127.0.0.1", []string{}},
		{"10.8.0.9", []string{"http://10.8.0.9:18767"}},
		{"192.168.87.1", []string{"http://192.168.87.1:18767"}},
	} {
		if got := inviteAddresses(tc.host, "18767", append([]lanAdapter{}, all...)); !reflect.DeepEqual(got, tc.want) {
			t.Errorf("listening on %q: got %q, want %q", tc.host, got, tc.want)
		}
	}
}

func TestLocalInviteConfigurationIsNotEmbedded(t *testing.T) {
	if _, err := fs.Stat(assets, "web/_local"); err == nil {
		t.Fatal("local networking files must stay out of the release")
	}
	if _, err := fs.Stat(assets, "web/invite.js"); err != nil {
		t.Fatal(err)
	}
}
