package com.stockup.backend.infrastructure.geocoding;

import com.stockup.backend.common.response.*;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/places")
public class PlaceSearchController {
    private final NominatimGeocoder geocoder;

    public PlaceSearchController(NominatimGeocoder geocoder) {
        this.geocoder = geocoder;
    }

    @GetMapping
    public ResponseEntity<ApiResponse<List<NominatimGeocoder.SearchResult>>> search(@RequestParam String query) {
        return ApiResponseFactory.success(ResponseMessage.FETCHED, geocoder.findPlaces(query.trim()));
    }

    @GetMapping("/reverse")
    public ResponseEntity<ApiResponse<String>> reverse(@RequestParam double lat, @RequestParam double lon) {
        return ApiResponseFactory.success(ResponseMessage.FETCHED, geocoder.findAddress(lat, lon));
    }
}
