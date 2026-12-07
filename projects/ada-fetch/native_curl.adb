with Interfaces.C; use Interfaces.C;
with Interfaces.C.Strings; use Interfaces.C.Strings;
with Interfaces; use Interfaces;
with System; use System;

package body Native_Curl is
   function Global_Init (Flags : long) return int
     with Import, Convention => C, External_Name => "curl_global_init";
   procedure Global_Cleanup
     with Import, Convention => C, External_Name => "curl_global_cleanup";
   function Easy_Init return Address
     with Import, Convention => C, External_Name => "curl_easy_init";
   procedure Easy_Cleanup (H : Address)
     with Import, Convention => C, External_Name => "curl_easy_cleanup";
   function Perform (H : Address) return int
     with Import, Convention => C, External_Name => "curl_easy_perform";
   function Configure (H : Address; URL : chars_ptr; F : Address;
                       Offset : Integer_64) return int
     with Import, Convention => C, External_Name => "ng_curl_configure";
   function Response (H : Address; Status : access long) return int
     with Import, Convention => C, External_Name => "ng_curl_response";
   function Fopen (Path, Mode : chars_ptr) return Address
     with Import, Convention => C, External_Name => "fopen";
   function Fclose (F : Address) return int
     with Import, Convention => C, External_Name => "fclose";
   function Strerror (Code : int) return chars_ptr
     with Import, Convention => C, External_Name => "curl_easy_strerror";

   procedure Check (Code : int) is
   begin
      if Code /= 0 then
         raise Program_Error with "libcurl: " & Value (Strerror (Code));
      end if;
   end Check;

   procedure Download (URL, Path : String; Offset : Integer_64) is
      H, F : Address := Null_Address;
      U, P, M : chars_ptr := Null_Ptr;
      Initialized : Boolean := False;
      Status : aliased long := 0;
      Result : int;
      procedure Cleanup is
         Ignored : int;
      begin
         if H /= Null_Address then Easy_Cleanup (H); H := Null_Address; end if;
         if F /= Null_Address then Ignored := Fclose (F); F := Null_Address; end if;
         Free (U); Free (P); Free (M);
         if Initialized then Global_Cleanup; Initialized := False; end if;
      end Cleanup;
   begin
      if Offset < 0 then raise Constraint_Error with "Negative resume offset"; end if;
      -- CURL_GLOBAL_DEFAULT = CURL_GLOBAL_SSL | CURL_GLOBAL_WIN32 = 3.
      Check (Global_Init (3));
      Initialized := True;
      H := Easy_Init;
      if H = Null_Address then raise Program_Error with "curl_easy_init failed"; end if;
      U := New_String (URL);
      P := New_String (Path);
      M := New_String (if Offset = 0 then "wb" else "ab");
      F := Fopen (P, M);
      if F = Null_Address then raise Program_Error with "Cannot open partial archive"; end if;
      Check (Configure (H, U, F, Offset));
      Check (Perform (H));
      Check (Response (H, Status'Access));
      if (Offset = 0 and then Status /= 200) or else
         (Offset > 0 and then Status /= 206)
      then
         raise Program_Error with "Unexpected HTTP response" & long'Image (Status);
      end if;
      Easy_Cleanup (H); H := Null_Address;
      Result := Fclose (F); F := Null_Address;
      if Result /= 0 then raise Program_Error with "Partial archive close failed"; end if;
      Cleanup;
   exception
      when others => Cleanup; raise;
   end Download;
end Native_Curl;
