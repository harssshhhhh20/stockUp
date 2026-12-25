package com.stockup.backend.infrastructure.geocoding;

import com.stockup.backend.common.exceptions.model.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.http.client.MockClientHttpResponse;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

class NominatimGeocoderTest {

    @Test
    void resolvesAndCachesAnAddressFromTheExistingProvider() {
        AtomicInteger requests = new AtomicInteger();
        var builder = RestClient.builder().requestInterceptor((request, body, execution) -> {
            requests.incrementAndGet();
            assertEquals("/reverse", request.getURI().getPath());
            assertTrue(request.getURI().getQuery().contains("lat=25.4&lon=81.86"));
            var response = new MockClientHttpResponse(
                    "{\"display_name\":\"Market Lane, Naini\"}".getBytes(StandardCharsets.UTF_8), HttpStatus.OK);
            response.getHeaders().setContentType(MediaType.APPLICATION_JSON);
            return response;
        });
        var geocoder = new NominatimGeocoder(builder, "https://geocoder.example", "StockUp/Test");
        assertEquals("Market Lane, Naini", geocoder.findAddress(25.4, 81.86));
        assertEquals("Market Lane, Naini", geocoder.findAddress(25.4, 81.86));
        assertEquals(1, requests.get());
        assertThrows(BadRequestException.class, () -> geocoder.findAddress(25.41, 81.86));
    }

    @Test
    void rejectsInvalidMapCoordinatesBeforeTheProviderRequest() {
        var geocoder = new NominatimGeocoder(RestClient.builder().requestInterceptor((request, body, execution) -> {
            throw new AssertionError("Invalid coordinates contacted the address provider");
        }), "https://geocoder.example", "StockUp/Test");
        assertThrows(BadRequestException.class, () -> geocoder.findAddress(Double.NaN, 81.86));
        assertThrows(BadRequestException.class, () -> geocoder.findAddress(25.4, 190));
    }
}
