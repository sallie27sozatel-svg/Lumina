with Interfaces;
package Native_Curl is
   -- Single transfer at a time; global libcurl lifecycle owned by this call.
   -- Caller owns exclusive access to destination and verifies snapshot digest.
   procedure Download (URL, Path : String; Offset : Interfaces.Integer_64);
end Native_Curl;
