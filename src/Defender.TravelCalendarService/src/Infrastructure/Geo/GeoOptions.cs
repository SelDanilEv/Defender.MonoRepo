namespace Defender.TravelCalendarService.Infrastructure.Geo;

public class GeoOptions
{
    public string UserAgentContact { get; set; } = string.Empty;
    public string UserAgentProduct { get; set; } = string.Empty;
    public bool TransitousEnabled { get; set; }
    public int TransitousDailyBudget { get; set; } = 600;
    public string PhotonBaseUrl { get; set; } = "https://photon.komoot.io";
    public string NominatimBaseUrl { get; set; } = "https://nominatim.openstreetmap.org";
    public string OsrmBaseUrl { get; set; } = "https://routing.openstreetmap.de";
    public string TransitousBaseUrl { get; set; } = "https://api.transitous.org";
    public int RequestTimeoutSeconds { get; set; } = 10;

    public string UserAgent => GeoUserAgent.Create(this);
}
