package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

type ApiConfig struct {
	DigikeyClientID         string `json:"digikeyClientId"`
	DigikeyClientSecret     string `json:"digikeyClientSecret"`
	DigikeySandbox          bool   `json:"digikeySandbox"`
	MouserAPIKey            string `json:"mouserApiKey"`
	EnableFindChipsFallback bool   `json:"enableFindChipsFallback"`
}

type PartCacheEntry struct {
	NormalizedMpn   string `json:"normalizedMpn"`
	Mpn             string `json:"mpn"`
	Manufacturer    string `json:"manufacturer"`
	Description     string `json:"description"`
	PackageCase     string `json:"packageCase"`
	MountingType    string `json:"mountingType"`
	Category        string `json:"category"`
	ThRouting       string `json:"thRouting,omitempty"`
	PinCount        int    `json:"pinCount"`
	XrayFlag        bool   `json:"xrayFlag"`
	FinePitchFlag   bool   `json:"finePitchFlag"`
	SuggestedMechOp string `json:"suggestedMechOpId,omitempty"`
	Source          string `json:"source"`
	DatasheetURL    string `json:"datasheetUrl,omitempty"`
	ProductURL      string `json:"productUrl,omitempty"`
	UpdatedAt       string `json:"updatedAt"`
}

type LookupResult struct {
	Mpn           string `json:"mpn"`
	Found         bool   `json:"found"`
	Source        string `json:"source,omitempty"`
	Manufacturer  string `json:"manufacturer,omitempty"`
	Description   string `json:"description,omitempty"`
	PackageCase   string `json:"packageCase,omitempty"`
	MountingType  string `json:"mountingType,omitempty"`
	Category      string `json:"category,omitempty"`
	PinCount      int    `json:"pinCount,omitempty"`
	XrayFlag      bool   `json:"xrayFlag,omitempty"`
	FinePitchFlag bool   `json:"finePitchFlag,omitempty"`
	DatasheetURL  string `json:"datasheetUrl,omitempty"`
	ProductURL    string `json:"productUrl,omitempty"`
	Error         string `json:"error,omitempty"`
}

type PartLookupClient struct {
	httpClient *http.Client

	tokenMu     sync.Mutex
	dkToken     string
	dkTokenHost string
	dkExpiry    time.Time
}

var (
	nonAlphaNumRe   = regexp.MustCompile(`[^A-Z0-9]+`)
	goXrayRe        = regexp.MustCompile(`(?i)\b(BGA|UFBGA|FBGA|LFBGA|TFBGA|VFBGA|CSP|WLCSP|QFN|VQFN|DFN|TDFN|UDFN|WSON|VSON|LGA|LCC|PLCC|SON-\d)\b`)
	goFinePitchRe   = regexp.MustCompile(`(?i)\b(0201|01005|008004|TQFP|LQFP|TSSOP|MSOP|SSOP|SC-?70|SOT-?363)\b`)
	goChemicalRe    = regexp.MustCompile(`(?i)\b(ADHESIVE|EPOXY|GREASE|THERMAL\s*(PASTE|COMPOUND)|LOCTITE|THREADLOCKER|RTV|SILICONE|POTTING|CONFORMAL\s*COAT|FLUX|SOLDER|PAINT|CLEANER|SOLVENT)\b`)
	goCableRe       = regexp.MustCompile(`(?i)\b(CABLE\s*ASSY|WIRE\s*HARNESS|RIBBON\s*CABLE|HOOK-?UP\s*WIRE|SLEEVING|HEAT[- ]?SHRINK|BRAID|TIE[- ]?WRAP|CABLE\s*TIE)\b`)
	goLabelRe       = regexp.MustCompile(`(?i)\b(LABEL|BARCODE|STICKER|DECAL|ESD\s*BAG|PACKAGING|CARTON)\b`)
	goMechRe        = regexp.MustCompile(`(?i)\b(ENCLOSURE|CHASSIS|STANDOFF|SPACER|SCREW|NUT|WASHER|RIVET|GASKET|HEATSINK|HEAT\s*SINK|DIN\s*RAIL|BRACKET|FASTENER)\b`)
	goSmdRe         = regexp.MustCompile(`(?i)\b(SURFACE\s*MOUNT|SMD|SMT|0201|0402|0603|0805|1206|SOT|SOD|SOIC|SSOP|TSSOP|QFN|QFP|BGA|DFN|LGA|SMA|SMB|SMC|DPAK|D2PAK)\b`)
	goThRe          = regexp.MustCompile(`(?i)\b(THROUGH\s*HOLE|THRU[- ]?HOLE|T/H|DIP|PDIP|RADIAL|AXIAL|TO-92|TO-220|TO-247|DO-41|HEADER|TERMINAL\s*BLOCK)\b`)
	goPinNumRe      = regexp.MustCompile(`(?i)(\d{1,3})`)
	goHtmlTitleRe   = regexp.MustCompile(`(?is)<title[^>]*>(.*?)</title>`)
	goHtmlMetaDesc  = regexp.MustCompile(`(?is)<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']`)
	goHtmlCaptchaRe = regexp.MustCompile(`(?i)(captcha|cf-challenge|verify you are human|access denied|robot check)`)
)

func newPartLookupClient() *PartLookupClient {
	return &PartLookupClient{
		httpClient: &http.Client{Timeout: 10 * time.Second},
	}
}

func normalizeMpnGo(mpn string) string {
	return nonAlphaNumRe.ReplaceAllString(strings.ToUpper(strings.TrimSpace(mpn)), "")
}

func classifyAttributes(combined, mountingType, packageCase string) (category string, pinCount int, xray, finePitch bool) {
	catText := strings.TrimSpace(combined + " " + packageCase)
	mountUpper := strings.ToUpper(mountingType)

	if goChemicalRe.MatchString(catText) {
		return "Chemical", 0, false, false
	}
	if goLabelRe.MatchString(catText) {
		return "LabelPack", 0, false, false
	}
	if goCableRe.MatchString(catText) {
		return "Cable", 0, false, false
	}
	if goMechRe.MatchString(catText) && !strings.Contains(strings.ToUpper(catText), "CONNECTOR") && !strings.Contains(strings.ToUpper(catText), "HEADER") {
		return "Mechanical", 0, false, false
	}

	xray = goXrayRe.MatchString(catText)
	finePitch = goFinePitchRe.MatchString(catText)

	if strings.Contains(mountUpper, "SURFACE") || strings.Contains(mountUpper, "SMD") || strings.Contains(mountUpper, "SMT") {
		return "SMD", 0, xray, finePitch
	}
	if strings.Contains(mountUpper, "THROUGH") || strings.Contains(mountUpper, "THRU") || strings.Contains(mountUpper, "CHASSIS") || strings.Contains(mountUpper, "PANEL") {
		if strings.Contains(mountUpper, "CHASSIS") || strings.Contains(mountUpper, "PANEL") {
			return "Mechanical", 0, false, false
		}
		return "TH", 0, false, false
	}
	if goThRe.MatchString(catText) {
		return "TH", 0, false, false
	}
	if goSmdRe.MatchString(catText) {
		return "SMD", 0, xray, finePitch
	}
	return "SMD", 0, xray, finePitch
}

func (c *PartLookupClient) getDigikeyToken(cfg ApiConfig) (string, string, error) {
	host := "https://api.digikey.com"
	if cfg.DigikeySandbox {
		host = "https://sandbox-api.digikey.com"
	}

	c.tokenMu.Lock()
	defer c.tokenMu.Unlock()

	if c.dkToken != "" && c.dkTokenHost == host && time.Now().Before(c.dkExpiry) {
		return c.dkToken, host, nil
	}

	form := url.Values{}
	form.Set("client_id", strings.TrimSpace(cfg.DigikeyClientID))
	form.Set("client_secret", strings.TrimSpace(cfg.DigikeyClientSecret))
	form.Set("grant_type", "client_credentials")

	req, err := http.NewRequest(http.MethodPost, host+"/v1/oauth2/token", strings.NewReader(form.Encode()))
	if err != nil {
		return "", host, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return "", host, fmt.Errorf("digikey auth request failed: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return "", host, fmt.Errorf("digikey auth HTTP %d: %s", resp.StatusCode, strings.TrimSpace(string(body)))
	}

	var parsed struct {
		AccessToken string `json:"access_token"`
		ExpiresIn   int    `json:"expires_in"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil || parsed.AccessToken == "" {
		return "", host, fmt.Errorf("digikey auth returned invalid token response")
	}

	ttl := parsed.ExpiresIn - 60
	if ttl < 60 {
		ttl = 60
	}
	c.dkToken = parsed.AccessToken
	c.dkTokenHost = host
	c.dkExpiry = time.Now().Add(time.Duration(ttl) * time.Second)
	return c.dkToken, host, nil
}

func (c *PartLookupClient) lookupDigikey(mpn string, cfg ApiConfig) LookupResult {
	token, host, err := c.getDigikeyToken(cfg)
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}

	payload, _ := json.Marshal(map[string]any{
		"Keywords": mpn,
		"Limit":    5,
	})
	req, err := http.NewRequest(http.MethodPost, host+"/products/v4/search/keyword", bytes.NewReader(payload))
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-DIGIKEY-Client-Id", strings.TrimSpace(cfg.DigikeyClientID))
	req.Header.Set("Authorization", "Bearer "+token)

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return LookupResult{Mpn: mpn, Found: false, Error: fmt.Sprintf("digikey HTTP %d", resp.StatusCode)}
	}

	var parsed struct {
		Products []struct {
			ManufacturerProductNumber string `json:"ManufacturerProductNumber"`
			DatasheetUrl              string `json:"DatasheetUrl"`
			ProductUrl                string `json:"ProductUrl"`
			Manufacturer              struct {
				Name string `json:"Name"`
			} `json:"Manufacturer"`
			Description struct {
				ProductDescription  string `json:"ProductDescription"`
				DetailedDescription string `json:"DetailedDescription"`
			} `json:"Description"`
			Category struct {
				Name string `json:"Name"`
			} `json:"Category"`
			Parameters []struct {
				ParameterText string `json:"ParameterText"`
				ValueText     string `json:"ValueText"`
			} `json:"Parameters"`
		} `json:"Products"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil || len(parsed.Products) == 0 {
		return LookupResult{Mpn: mpn, Found: false, Error: "not found on DigiKey"}
	}

	normTarget := normalizeMpnGo(mpn)
	selected := parsed.Products[0]
	for _, p := range parsed.Products {
		if normalizeMpnGo(p.ManufacturerProductNumber) == normTarget {
			selected = p
			break
		}
	}

	mountingType := ""
	packageCase := ""
	pinCount := 0
	for _, param := range selected.Parameters {
		key := strings.ToLower(param.ParameterText)
		val := strings.TrimSpace(param.ValueText)
		switch {
		case strings.Contains(key, "mounting type"):
			mountingType = val
		case strings.Contains(key, "package / case") || strings.Contains(key, "supplier device package"):
			if packageCase == "" {
				packageCase = val
			}
		case strings.Contains(key, "number of positions") || strings.Contains(key, "number of pins"):
			if pinCount == 0 {
				if m := goPinNumRe.FindString(val); m != "" {
					if n, err := strconv.Atoi(m); err == nil {
						pinCount = n
					}
				}
			}
		}
	}

	desc := selected.Description.ProductDescription
	if desc == "" {
		desc = selected.Description.DetailedDescription
	}
	combined := strings.Join([]string{selected.Category.Name, desc, selected.Description.DetailedDescription, packageCase}, " ")
	cat, _, xray, finePitch := classifyAttributes(combined, mountingType, packageCase)

	return LookupResult{
		Mpn:           mpn,
		Found:         true,
		Source:        "digikey",
		Manufacturer:  selected.Manufacturer.Name,
		Description:   desc,
		PackageCase:   packageCase,
		MountingType:  mountingType,
		Category:      cat,
		PinCount:      pinCount,
		XrayFlag:      xray,
		FinePitchFlag: finePitch,
		DatasheetURL:  selected.DatasheetUrl,
		ProductURL:    selected.ProductUrl,
	}
}

func (c *PartLookupClient) lookupMouser(mpn string, cfg ApiConfig) LookupResult {
	apiKey := url.QueryEscape(strings.TrimSpace(cfg.MouserAPIKey))
	endpoint := "https://api.mouser.com/api/v1/search/partnumber?apiKey=" + apiKey
	payload, _ := json.Marshal(map[string]any{
		"SearchByPartRequest": map[string]string{
			"mouserPartNumber": mpn,
		},
	})

	req, err := http.NewRequest(http.MethodPost, endpoint, bytes.NewReader(payload))
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return LookupResult{Mpn: mpn, Found: false, Error: fmt.Sprintf("mouser HTTP %d", resp.StatusCode)}
	}

	var parsed struct {
		SearchResults struct {
			Parts []struct {
				ManufacturerPartNumber string `json:"ManufacturerPartNumber"`
				Manufacturer           string `json:"Manufacturer"`
				Description            string `json:"Description"`
				Category               string `json:"Category"`
				DataSheetUrl           string `json:"DataSheetUrl"`
				ProductDetailUrl       string `json:"ProductDetailUrl"`
				ProductAttributes      []struct {
					AttributeName  string `json:"AttributeName"`
					AttributeValue string `json:"AttributeValue"`
				} `json:"ProductAttributes"`
			} `json:"Parts"`
		} `json:"SearchResults"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil || len(parsed.SearchResults.Parts) == 0 {
		return LookupResult{Mpn: mpn, Found: false, Error: "not found on Mouser"}
	}

	part := parsed.SearchResults.Parts[0]
	mountingType := ""
	packageCase := ""
	pinCount := 0
	for _, attr := range part.ProductAttributes {
		k := strings.ToLower(attr.AttributeName)
		v := strings.TrimSpace(attr.AttributeValue)
		if strings.Contains(k, "mounting style") || strings.Contains(k, "mounting type") {
			mountingType = v
		} else if strings.Contains(k, "package") || strings.Contains(k, "case") {
			if packageCase == "" {
				packageCase = v
			}
		} else if strings.Contains(k, "number of positions") || strings.Contains(k, "number of contacts") || strings.Contains(k, "pins") {
			if pinCount == 0 {
				if m := goPinNumRe.FindString(v); m != "" {
					if n, err := strconv.Atoi(m); err == nil {
						pinCount = n
					}
				}
			}
		}
	}

	combined := strings.Join([]string{part.Category, part.Description, packageCase}, " ")
	cat, _, xray, finePitch := classifyAttributes(combined, mountingType, packageCase)

	return LookupResult{
		Mpn:           mpn,
		Found:         true,
		Source:        "mouser",
		Manufacturer:  part.Manufacturer,
		Description:   part.Description,
		PackageCase:   packageCase,
		MountingType:  mountingType,
		Category:      cat,
		PinCount:      pinCount,
		XrayFlag:      xray,
		FinePitchFlag: finePitch,
		DatasheetURL:  part.DataSheetUrl,
		ProductURL:    part.ProductDetailUrl,
	}
}

func (c *PartLookupClient) lookupFindChips(mpn string) LookupResult {
	searchURL := "https://www.findchips.com/search/" + url.PathEscape(strings.TrimSpace(mpn))
	req, err := http.NewRequest(http.MethodGet, searchURL, nil)
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: err.Error()}
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
	req.Header.Set("Accept", "text/html,application/xhtml+xml")

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return LookupResult{Mpn: mpn, Found: false, Error: "findchips unreachable"}
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusForbidden || resp.StatusCode == http.StatusTooManyRequests {
		return LookupResult{Mpn: mpn, Found: false, Error: fmt.Sprintf("findchips blocked (HTTP %d)", resp.StatusCode)}
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return LookupResult{Mpn: mpn, Found: false, Error: fmt.Sprintf("findchips HTTP %d", resp.StatusCode)}
	}

	bodyBytes, _ := io.ReadAll(io.LimitReader(resp.Body, 512<<10))
	page := string(bodyBytes)
	if goHtmlCaptchaRe.MatchString(page) {
		return LookupResult{Mpn: mpn, Found: false, Error: "findchips returned bot verification page"}
	}

	title := ""
	if m := goHtmlTitleRe.FindStringSubmatch(page); len(m) > 1 {
		title = strings.TrimSpace(html.UnescapeString(m[1]))
	}
	desc := ""
	if m := goHtmlMetaDesc.FindStringSubmatch(page); len(m) > 1 {
		desc = strings.TrimSpace(html.UnescapeString(m[1]))
	}
	if desc == "" && title == "" {
		return LookupResult{Mpn: mpn, Found: false, Error: "no parseable data from findchips"}
	}
	combined := title + " " + desc
	if !strings.Contains(strings.ToUpper(combined), strings.ToUpper(mpn)) {
		return LookupResult{Mpn: mpn, Found: false, Error: "not found on findchips"}
	}

	cat, _, xray, finePitch := classifyAttributes(combined, "", "")
	return LookupResult{
		Mpn:           mpn,
		Found:         true,
		Source:        "findchips",
		Description:   desc,
		Category:      cat,
		XrayFlag:      xray,
		FinePitchFlag: finePitch,
		ProductURL:    searchURL,
	}
}

func (c *PartLookupClient) LookupSingle(mpn string, cfg ApiConfig) LookupResult {
	var errs []string
	if strings.TrimSpace(cfg.DigikeyClientID) != "" && strings.TrimSpace(cfg.DigikeyClientSecret) != "" {
		res := c.lookupDigikey(mpn, cfg)
		if res.Found {
			return res
		}
		if res.Error != "" {
			errs = append(errs, res.Error)
		}
	}
	if strings.TrimSpace(cfg.MouserAPIKey) != "" {
		res := c.lookupMouser(mpn, cfg)
		if res.Found {
			return res
		}
		if res.Error != "" {
			errs = append(errs, res.Error)
		}
	}
	if cfg.EnableFindChipsFallback {
		res := c.lookupFindChips(mpn)
		if res.Found {
			return res
		}
		if res.Error != "" {
			errs = append(errs, res.Error)
		}
	}
	if len(errs) == 0 {
		return LookupResult{Mpn: mpn, Found: false, Error: "No API providers configured"}
	}
	return LookupResult{Mpn: mpn, Found: false, Error: strings.Join(errs, "; ")}
}

func (c *PartLookupClient) TestConnection(provider string, cfg ApiConfig) (bool, string) {
	switch strings.ToLower(provider) {
	case "digikey":
		if strings.TrimSpace(cfg.DigikeyClientID) == "" || strings.TrimSpace(cfg.DigikeyClientSecret) == "" {
			return false, "Enter DigiKey Client ID and Client Secret first."
		}
		_, host, err := c.getDigikeyToken(cfg)
		if err != nil {
			return false, err.Error()
		}
		return true, "Connected to DigiKey OAuth2 (" + host + ")"
	case "mouser":
		if strings.TrimSpace(cfg.MouserAPIKey) == "" {
			return false, "Enter Mouser API Key first."
		}
		res := c.lookupMouser("RC0402FR-0710KL", cfg)
		if res.Found {
			return true, "Connected to Mouser Search API (sample MPN verified)."
		}
		return false, "Mouser check failed: " + res.Error
	case "findchips":
		res := c.lookupFindChips("RC0402FR-0710KL")
		if res.Found {
			return true, "FindChips reachable and returned metadata."
		}
		return false, "FindChips fallback unavailable: " + res.Error
	default:
		return false, "Unknown provider: " + provider
	}
}
