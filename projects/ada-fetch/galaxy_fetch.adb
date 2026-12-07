with Ada.Command_Line;
with Ada.Characters.Handling;
with Ada.Directories;
with Ada.Exceptions;
with Ada.Text_IO;
with GNAT.OS_Lib;

procedure Galaxy_Fetch is
   use Ada.Command_Line;
   use Ada.Directories;
   use Ada.Text_IO;
   use GNAT.OS_Lib;

   URL : constant String := "https://downloads.spansh.co.uk/galaxy.json.gz";
   Final_Name : constant String := "galaxy.json.gz";
   Part_Name : constant String := "galaxy.json.gz.part";
   Lock_Name : constant String := ".galaxy-fetch.lock";
   Digest_Name : constant String := ".galaxy-fetch.digest";
   Locked : Boolean := False;
   type Mode_Type is (Fresh, Fresh_Hash, Resume_Hash, Verify_Hash);
   Mode : Mode_Type := Fresh;

   procedure Fail (Message : String) is
   begin
      raise Program_Error with Message;
   end Fail;

   procedure Run (Name : String; Args : Argument_List) is
      Program : String_Access := Locate_Exec_On_Path (Name);
      Status : Integer;
   begin
      if Program = null then
         Fail ("Missing executable: " & Name);
      end if;
      Status := Spawn (Program.all, Args);
      Free (Program);
      if Status /= 0 then
         Fail (Name & " failed, status" & Integer'Image (Status));
      end if;
   end Run;

   function A (S : String) return String_Access is (new String'(S));

   procedure Download is
      Common : constant Argument_List :=
        (A ("--disable"), A ("--fail"), A ("--location"),
         A ("--proto"), A ("=https"), A ("--proto-redir"), A ("=https"),
         A ("--globoff"), A ("--connect-timeout"), A ("30"),
         A ("--speed-limit"), A ("1024"), A ("--speed-time"), A ("120"),
         A ("--output"), A (Part_Name));
   begin
      if Mode = Resume_Hash then
         Run ("curl", Common & Argument_List'
              (A ("--continue-at"), A ("-"), A ("--url"), A (URL)));
      else
         Run ("curl", Common & Argument_List'
              (A ("--retry"), A ("3"), A ("--url"), A (URL)));
      end if;
   end Download;

   function Hex_Digest (S : String) return Boolean is
     (S'Length = 64 and then
      (for all C of S => C in '0' .. '9' | 'a' .. 'f' | 'A' .. 'F'));

   procedure Check_Digest (Expected : String) is
      Input : File_Type;
   begin
      if not Hex_Digest (Expected) then
         Fail ("Expected SHA-256 must be 64 hex characters");
      end if;
      Run ("openssl", (A ("dgst"), A ("-sha256"), A ("-r"),
                       A ("-out"), A (Digest_Name), A (Part_Name)));
      Open (Input, In_File, Digest_Name);
      declare
         Line : constant String := Get_Line (Input);
      begin
         Close (Input);
         Delete_File (Digest_Name);
         if Line'Length < 64 or else
           Ada.Characters.Handling.To_Lower
             (Line (Line'First .. Line'First + 63)) /=
           Ada.Characters.Handling.To_Lower (Expected)
         then
            Fail ("SHA-256 mismatch: partial archive retained");
         end if;
      end;
   end Check_Digest;

   procedure Unlock is
   begin
      if Locked then
         Delete_Directory (Lock_Name);
         Locked := False;
      end if;
   end Unlock;
begin
   if Argument_Count /= 1 and Argument_Count /= 3 then
      Fail ("Usage: galaxy_fetch DEST [--sha256 HEX | --resume HEX | --verify HEX]");
   end if;
   if Argument_Count = 3 then
      if Argument (2) = "--sha256" then
         Mode := Fresh_Hash;
      elsif Argument (2) = "--resume" then
         Mode := Resume_Hash;
      elsif Argument (2) = "--verify" then
         Mode := Verify_Hash;
      else
         Fail ("Unknown option");
      end if;
      if not Hex_Digest (Argument (3)) then
         Fail ("Expected SHA-256 must be 64 hex characters");
      end if;
   end if;
   -- Only use an existing, trusted local destination. No directory creation.
   Set_Directory (Argument (1));
   -- Atomic directory creation is a cooperative exclusive lock.
   Create_Directory (Lock_Name);
   Locked := True;
   if Exists (Final_Name) then
      Fail ("Final archive already exists; refusing overwrite");
   end if;
   if Mode = Fresh or else Mode = Fresh_Hash then
      if Exists (Part_Name) then
         Fail ("Partial exists: verify/resume with trusted digest or archive it manually");
      end if;
   else
      if not Exists (Part_Name) or else Kind (Part_Name) /= Ordinary_File then
         Fail ("No regular partial archive to resume/verify");
      end if;
   end if;
   Put_Line ("[FETCH] " & URL);
   if Mode /= Verify_Hash then
      Download;
   end if;
   if Mode /= Fresh then
      Put_Line ("[SHA256] Checking against caller-supplied expected digest");
      Check_Digest (Argument (3));
   end if;
   Put_Line ("[GZIP] Checking archive structure and CRC");
   Run ("gzip", (A ("-t"), A (Part_Name)));
   -- POSIX hard link in same directory: publish without replacing an existing file.
   -- No forced replacement and no cross-device copy.
   if Exists (Final_Name) then
      Fail ("Final archive appeared during transfer");
   end if;
   Run ("ln", (A (Part_Name), A (Final_Name)));
   Delete_File (Part_Name);
   Unlock;
   Put_Line ("[COMPLETE] " & Full_Name (Final_Name));
   if Mode = Fresh then
      Put_Line ("No trusted expected SHA-256 supplied; gzip integrity only.");
   end if;
   Set_Exit_Status (Success);
exception
   when E : others =>
      Put_Line (Standard_Error, "[FAILED] " & Ada.Exceptions.Exception_Message (E));
      begin
         Unlock;
      exception
         when others =>
            Put_Line (Standard_Error, "Lock cleanup failed; inspect manually.");
      end;
      Set_Exit_Status (Failure);
end Galaxy_Fetch;
