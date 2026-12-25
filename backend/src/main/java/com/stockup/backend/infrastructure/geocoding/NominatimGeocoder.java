package com.stockup.backend.infrastructure.geocoding;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.util.UriBuilder;
import com.stockup.backend.common.exceptions.model.BadRequestException;

import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.function.Function;

/**
 * OpenStreetMap's geocoder for shop registration, submitted address searches
 * and resolving a shopper's selected map point.
 *
 * The phone can't do this itself: Android's geocoder refuses to run without
 * location permission, and there is no native reverse geocoder on web.
 * Shopper requests are throttled and cached. The provider requires an
 * identifying User-Agent and does not allow autocomplete.
 *
 * Small Indian streets are often missing from OSM, so the lookup falls back to
 * the PIN code — a few km out at worst, and the shopkeeper can always re-pin
 * with "Use my current location". It never falls back to the city alone: a
 * city centre can be 15 km from the shop, which would put it in the wrong
 * neighbourhood's "nearby" results.
 */
@Component
public class NominatimGeocoder implements AddressGeocoder {

    private static final Logger log = LoggerFactory.getLogger(NominatimGeocoder.class);

    private record Place(String lat, String lon) {
    }

    public record SearchResult(@com.fasterxml.jackson.annotation.JsonProperty("display_name") String address,
                               double lat, double lon) {}
    private final RestClient restClient;
    private final java.util.Map<String, List<SearchResult>> recent = new java.util.LinkedHashMap<>();
    private final java.util.Map<String, String> recentAddresses = new java.util.LinkedHashMap<>();
    private long nextSearch;

    public synchronized List<SearchResult> findPlaces(String query) {
        if (query.length() < 3 || query.length() > 200) {
            throw new BadRequestException("Enter 3 to 200 characters.");
        }
        String key = query.toLowerCase(java.util.Locale.ROOT);
        if (recent.containsKey(key)) return recent.get(key);
        reserveSearch();
        var results = restClient.get().uri(uri -> uri.path("/search")
                .queryParam("format", "jsonv2").queryParam("limit", 5).queryParam("q", "{query}").build(query))
                .retrieve().body(new ParameterizedTypeReference<List<SearchResult>>() {});
        if (results == null) return List.of();
        if (recent.size() >= 128) recent.remove(recent.keySet().iterator().next());
        recent.put(key, results);
        return results;
    }

    private record ReverseResult(@com.fasterxml.jackson.annotation.JsonProperty("display_name") String address) {}

    public synchronized String findAddress(double latitude, double longitude) {
        if (!Double.isFinite(latitude) || !Double.isFinite(longitude)
                || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
            throw new BadRequestException("Choose a valid map location.");
        }
        String key = Math.round(latitude * 100_000) + ":" + Math.round(longitude * 100_000);
        if (recentAddresses.containsKey(key)) return recentAddresses.get(key);
        reserveSearch();
        String address;
        try {
            var result = restClient.get().uri(uri -> uri.path("/reverse").queryParam("format", "jsonv2")
                    .queryParam("lat", latitude).queryParam("lon", longitude).build())
                    .retrieve().body(ReverseResult.class);
            address = result == null || result.address() == null ? "" : result.address();
        } catch (HttpClientErrorException.NotFound ignored) {
            address = "";
        }
        if (recentAddresses.size() >= 128) recentAddresses.remove(recentAddresses.keySet().iterator().next());
        recentAddresses.put(key, address);
        return address;
    }

    private void reserveSearch() {
        if (nextSearch != 0 && System.nanoTime() - nextSearch < 0) {
            throw new BadRequestException("Please wait a moment and search again.");
        }
        nextSearch = System.nanoTime() + Duration.ofSeconds(1).toNanos();
    }

    public NominatimGeocoder(
            RestClient.Builder builder,
            @Value("${stockup.geocoding.base-url:https://nominatim.openstreetmap.org}") String baseUrl,
            @Value("${stockup.geocoding.user-agent:StockUp/1.0 (shop address lookup)}") String userAgent
    ) {
        // A geocoder that hangs would hang shop sign-up with it.
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(8));

        this.restClient = builder
                .requestFactory(factory)
                .baseUrl(baseUrl)
                .defaultHeader("User-Agent", userAgent)
                .build();
    }

    @Override
    public Optional<Coordinates> geocode(
            String street,
            String city,
            String state,
            String postalCode,
            String country
    ) {
        Optional<Coordinates> exact = search(uri -> uri
                .queryParam("street", street)
                .queryParam("city", city)
                .queryParam("state", state)
                .queryParam("postalcode", postalCode)
                .queryParam("country", country)
                .build());

        if (exact.isPresent()) {
            return exact;
        }

        return search(uri -> uri
                .queryParam("postalcode", postalCode)
                .queryParam("country", country)
                .build());
    }

    private Optional<Coordinates> search(Function<UriBuilder, URI> query) {
        try {
            List<Place> places = restClient.get()
                    .uri(uri -> query.apply(uri
                            .path("/search")
                            .queryParam("format", "jsonv2")
                            .queryParam("limit", 1)))
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<Place>>() {
                    });

            if (places == null || places.isEmpty()) {
                return Optional.empty();
            }

            Place place = places.getFirst();
            return Optional.of(new Coordinates(
                    Double.parseDouble(place.lat()),
                    Double.parseDouble(place.lon())
            ));

        } catch (Exception ex) {
            // Treated as "not found": the caller asks the shopkeeper to use
            // their current location instead, which always works.
            log.warn("Geocoding failed", ex);
            return Optional.empty();
        }
    }
}
