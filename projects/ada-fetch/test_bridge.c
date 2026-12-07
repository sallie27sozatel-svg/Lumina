#include <assert.h>
#include <stdio.h>
#include <stdint.h>
#include <curl/curl.h>
int ng_curl_configure(CURL *, const char *, FILE *, int64_t);
int ng_curl_response(CURL *, long *);
int main(void) {
    assert(curl_global_init(CURL_GLOBAL_DEFAULT)==CURLE_OK);
    CURL *h=curl_easy_init(); FILE *f=tmpfile(); assert(h && f);
    assert(ng_curl_configure(h,"file:///etc/hosts",f,-1)==CURLE_BAD_FUNCTION_ARGUMENT);
    assert(ng_curl_configure(h,"file:///etc/hosts",f,0)==CURLE_OK);
    assert(curl_easy_perform(h)==CURLE_UNSUPPORTED_PROTOCOL);
    long status=-1; assert(ng_curl_response(h,&status)==CURLE_OK && status==0);
    assert(ftell(f)==0);
    curl_easy_cleanup(h); assert(fclose(f)==0); curl_global_cleanup();
    puts("PASS: typed bridge, negative offset rejection, HTTPS-only protocol rejection, no output written");
}
