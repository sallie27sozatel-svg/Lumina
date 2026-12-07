with Ada.Characters.Handling;
with Ada.Directories;
with Ada.Strings;
with Ada.Strings.Fixed;
with Ada.Streams; use Ada.Streams;
with Ada.Streams.Stream_IO;
with AWS.Client;
with AWS.Headers;
with AWS.Messages;
with AWS.Response;

package body AWS_Transport is
   use type AWS.Messages.Status_Code;
   use type AWS.Net.SSL.Config;

   procedure Fetch_Partial
     (TLS_Config : AWS.Net.SSL.Config;
      Path       : String;
      Bytes      : out Stream_Element_Offset)
   is
      package IO renames Ada.Streams.Stream_IO;
      Connection : AWS.Client.HTTP_Connection;
      Reply      : AWS.Response.Data;
      Headers    : AWS.Headers.List;
      File       : IO.File_Type;
      Buffer     : Stream_Element_Array (1 .. 1_048_576);
      Last       : Stream_Element_Offset;
      Expected   : Stream_Element_Offset;
      Received   : Stream_Element_Offset := 0;

      function Normal (S : String) return String is
        (Ada.Characters.Handling.To_Lower
           (Ada.Strings.Fixed.Trim (S, Ada.Strings.Both)));
   begin
      Bytes := 0;
      if TLS_Config = AWS.Net.SSL.Null_Config then
         raise Program_Error with "Explicit verified TLS configuration required";
      end if;
      if not AWS.Net.SSL.Get_Check_Certificate (TLS_Config) then
         raise Program_Error with "TLS certificate verification disabled";
      end if;
      if Ada.Directories.Exists (Path) then
         raise Program_Error with "Refusing to overwrite partial archive";
      end if;
      Headers.Add ("Accept-Encoding", "identity");
      AWS.Client.Create
        (Connection, "https://downloads.spansh.co.uk/galaxy.json.gz",
         Persistent => False, Retry => 0, Server_Push => True,
         Timeouts => AWS.Client.Timeouts (Connect => 30.0, Send => 30.0,
                                         Receive => 120.0),
         SSL_Config => TLS_Config,
         HTTP_Version => AWS.Client.HTTP_Default);
      AWS.Client.Get (Connection, Reply, Headers => Headers);
      if AWS.Response.Status_Code (Reply) /= AWS.Messages.S200 then
         raise Program_Error with "Expected HTTP 200; no archive written";
      end if;
      declare
         Encoding : constant String :=
           Normal (AWS.Response.Header (Reply, "Content-Encoding"));
         Transfer : constant String :=
           Normal (AWS.Response.Header (Reply, "Transfer-Encoding"));
      begin
         if Encoding /= "" and then Encoding /= "identity" then
            raise Program_Error with "Unexpected HTTP content encoding";
         end if;
         if Transfer /= "" then
            raise Program_Error with "Strict prototype requires Content-Length framing";
         end if;
      end;
      Expected := AWS.Response.Content_Length (Reply);
      if Expected <= 0 then
         raise Program_Error with "Missing or invalid positive Content-Length";
      end if;
      IO.Create (File, IO.Out_File, Path);
      while Received < Expected loop
         declare
            Limit : constant Stream_Element_Offset :=
              Stream_Element_Offset'Min (Buffer'Length, Expected - Received);
         begin
            AWS.Client.Read (Connection, Buffer (1 .. Limit), Last);
            if Last /= Limit then
               raise Program_Error with "Premature end of HTTP response";
            end if;
            IO.Write (File, Buffer (1 .. Last));
            Received := Received + Last;
         end;
      end loop;
      IO.Close (File);
      Bytes := Received;
      -- Controlled connection finalization closes socket. Successful return
      -- establishes only exact length, NOT authenticated snapshot identity.
      -- Caller must verify original archive SHA-256 and gzip before publish.
   exception
      when others =>
         if IO.Is_Open (File) then IO.Close (File); end if;
         raise;
   end Fetch_Partial;
end AWS_Transport;
