with AWS.Net.SSL;
with Ada.Streams;

package AWS_Transport is
   -- Experimental HTTP/1.1 transport. Caller owns exclusive archive lock,
   -- verified OpenSSL CA configuration and subsequent SHA-256/gzip checks.
   -- Never publishes a final archive. Fresh transfer only.
   procedure Fetch_Partial
     (TLS_Config : AWS.Net.SSL.Config;
      Path       : String;
      Bytes      : out Ada.Streams.Stream_Element_Offset);
end AWS_Transport;
