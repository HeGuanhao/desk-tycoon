package update

import "encoding/base64"

// DeskTycoon/1, windows-amd64. Only the public half belongs in the program.
const PublicKey = "trSbjOMP7ehQMXsI5vggpodjWPfOqi8+C6aAWMJqlL8="

var verificationKey, _ = base64.StdEncoding.Strict().DecodeString(PublicKey)
