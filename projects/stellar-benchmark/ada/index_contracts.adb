package body Index_Contracts with SPARK_Mode is
   function Lower_Bound (Ids : Id_Array; Key : U64) return Natural is
      Lo : Natural := 0;
      Hi : Natural := Ids'Last + 1;
      Mid : Natural;
   begin
      while Lo < Hi loop
         pragma Loop_Invariant (Lo <= Hi and Hi <= Ids'Last + 1);
         pragma Loop_Invariant
           (for all I in Ids'Range =>
              (if I < Lo then Ids (I) < Key else True));
         pragma Loop_Invariant
           (for all I in Ids'Range =>
              (if I >= Hi then Ids (I) >= Key else True));
         pragma Loop_Variant (Decreases => Hi - Lo);
         Mid := Lo + (Hi - Lo) / 2;
         if Ids (Mid) < Key then
            Lo := Mid + 1;
         else
            Hi := Mid;
         end if;
      end loop;
      return Lo;
   end Lower_Bound;
end Index_Contracts;
