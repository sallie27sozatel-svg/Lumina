with Ada.Command_Line;
with Ada.Directories;
with Ada.Exceptions;
with Ada.Text_IO;
with GNAT.OS_Lib;

procedure Lumina_Acquire is
   use Ada.Command_Line;
   use Ada.Directories;
   use Ada.Text_IO;
   use GNAT.OS_Lib;
   use type GNAT.OS_Lib.String_Access;

   procedure Fetch (Source, Batch, Worker, Escript : String) is
      Dir  : constant String := Compose (Batch, Source);
      Args : Argument_List :=
        (new String'(Worker), new String'(Source), new String'(Dir));
      Code : Integer;
      Mark : Ada.Text_IO.File_Type;
   begin
      Create_Directory (Dir);
      Code := Spawn (Escript, Args);
      for A of Args loop
         Free (A);
      end loop;
      if Code /= 0 then
         raise Program_Error with Source & " transfer failed";
      end if;
      if not Exists (Compose (Dir, "manifest.json")) then
         raise Program_Error with Source & " missing manifest";
      end if;
      Put_Line (Source & ": settling for 300 seconds");
      delay 300.0;
      -- Consumers must ignore every directory without this marker.
      Create (Mark, Out_File, Compose (Dir, "READY.part"));
      Put_Line (Mark, "ready");
      Close (Mark);
      Rename (Compose (Dir, "READY.part"), Compose (Dir, "READY"));
      Put_Line (Source & ": ready at " & Dir);
   end Fetch;

begin
   if Argument_Count /= 1 then
      Put_Line (Standard_Error, "Usage: lumina_acquire NEW_BATCH_DIRECTORY");
      Set_Exit_Status (Failure);
      return;
   end if;
   declare
      Batch   : constant String := Full_Name (Argument (1));
      Worker  : constant String := Full_Name ("lumina_fetch.escript");
      Escript : String_Access := Locate_Exec_On_Path ("escript");
   begin
      if Escript = null or else not Exists (Worker) then
         raise Program_Error with "Erlang escript or worker not found";
      end if;
      if Exists (Batch) then
         raise Program_Error with "Use a new batch directory";
      end if;
      Create_Directory (Batch);
      Fetch ("spansh", Batch, Worker, Escript.all);
      Fetch ("edsm", Batch, Worker, Escript.all);
      Free (Escript);
   end;
exception
   when E : others =>
      Put_Line (Standard_Error, Ada.Exceptions.Exception_Message (E));
      Set_Exit_Status (Failure);
end Lumina_Acquire;
