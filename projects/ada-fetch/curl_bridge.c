#include <curl/curl.h>
#include <stdint.h>
#include <stdio.h>
#if LIBCURL_VERSION_NUM < 0x075500
#error libcurl 7.85.0 or newer required
#endif
int ng_curl_configure(CURL *h, const char *url, FILE *out, int64_t offset) {
    CURLcode rc;
    if (!h || !url || !out || offset < 0 || (int64_t)(curl_off_t)offset != offset)
        return CURLE_BAD_FUNCTION_ARGUMENT;
#define SET(opt, val) do { rc = curl_easy_setopt(h, opt, val); if (rc != CURLE_OK) return rc; } while (0)
    SET(CURLOPT_URL, url);
    SET(CURLOPT_PROTOCOLS_STR, "https");
    SET(CURLOPT_REDIR_PROTOCOLS_STR, "https");
    SET(CURLOPT_FOLLOWLOCATION, 1L);
    SET(CURLOPT_MAXREDIRS, 5L);
    SET(CURLOPT_FAILONERROR, 1L);
    SET(CURLOPT_SSL_VERIFYPEER, 1L);
    SET(CURLOPT_SSL_VERIFYHOST, 2L);
    SET(CURLOPT_NOSIGNAL, 1L);
    SET(CURLOPT_CONNECTTIMEOUT, 30L);
    SET(CURLOPT_LOW_SPEED_LIMIT, 1024L);
    SET(CURLOPT_LOW_SPEED_TIME, 120L);
    SET(CURLOPT_HTTP_CONTENT_DECODING, 0L);
    SET(CURLOPT_WRITEDATA, out);
    SET(CURLOPT_RESUME_FROM_LARGE, (curl_off_t)offset);
#undef SET
    return CURLE_OK;
}
int ng_curl_response(CURL *h, long *status) {
    return curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, status);
}
