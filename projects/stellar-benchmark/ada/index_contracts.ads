package Index_Contracts with SPARK_Mode is
   type U64 is mod 2 ** 64;
   type Id_Array is array (Natural range <>) of U64;

   function Valid_Slice
     (Offset, Length, File_Size : U64) return Boolean
   is (Offset <= File_Size and then Length <= File_Size - Offset);

   function Strictly_Sorted (Ids : Id_Array) return Boolean is
     (for all I in Ids'Range =>
        (for all J in Ids'Range =>
           (if I < J then Ids (I) < Ids (J) else True)));

   -- Result is the first index whose ID >= Key, or Ids'Last + 1.
   -- Zero-based, nonempty arrays in this initial proof candidate.
   function Lower_Bound (Ids : Id_Array; Key : U64) return Natural
     with Pre => Ids'Length > 0
                 and then Ids'First = 0
                 and then Ids'Last < Natural'Last
                 and then Strictly_Sorted (Ids),
          Post => Lower_Bound'Result <= Ids'Last + 1
                  and then
                    (for all I in Ids'Range =>
                      (if I < Lower_Bound'Result
                       then Ids (I) < Key else Ids (I) >= Key));
end Index_Contracts;
