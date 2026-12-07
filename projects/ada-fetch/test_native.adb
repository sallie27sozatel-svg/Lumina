with Ada.Directories;
with Ada.Text_IO;
with Native_Curl;

procedure Test_Native is
   use type Ada.Directories.File_Size;
   Denied : Boolean := False;
begin
   begin
      Native_Curl.Download ("file:///etc/hosts", "denied.part", 0);
   exception
      when Program_Error => Denied := True;
   end;
   if not Denied or else not Ada.Directories.Exists ("denied.part")
     or else Ada.Directories.Size ("denied.part") /= 0
   then
      raise Program_Error with "Non-HTTPS transfer was not safely rejected";
   end if;
   Ada.Text_IO.Put_Line ("PASS: Ada native interface rejects non-HTTPS URL");
end Test_Native;
